const { Op, UniqueConstraintError } = require('sequelize');
const { sequelize, Budget, Category, Transaction } = require('../models');
const { findOwnedCategory } = require('./lookup');
const { toNumber, toCents, fromCents } = require('../utils/money');
const { currentMonthStr, firstOfMonth, firstOfNextMonth } = require('../utils/date');
const AppError = require('../utils/AppError');

const INCLUDE = [{ model: Category, as: 'category', attributes: ['id', 'name', 'type'] }];

/**
 * Total pengeluaran (EXPENSE) pada satu kategori dalam bulan dari tanggal tertentu,
 * dari seluruh sumber uang (REQ-BDG-3). Transfer tidak dihitung (REQ-TRF-6).
 */
const getCategoryMonthSpending = async (userId, categoryId, dateStr, transaction) => {
  const total = await Transaction.sum('amount', {
    where: {
      userId,
      categoryId,
      type: 'EXPENSE',
      trxDate: { [Op.gte]: firstOfMonth(dateStr), [Op.lt]: firstOfNextMonth(dateStr) },
    },
    transaction,
  });
  return toNumber(total);
};

// Hitung status dan progres anggaran (dipakai oleh list/create/update & dashboard)
const computeBudgetProgress = (budget, usedAmount) => {
  const limitAmount = toNumber(budget.limitAmount);
  const limitCents = toCents(limitAmount);
  const usedCents = toCents(usedAmount);
  const remainingAmount = fromCents(limitCents - usedCents);
  const usedPercent = limitCents > 0 ? Math.floor((usedCents * 100) / limitCents) : 0;

  let status = 'SAFE';
  if (usedCents > limitCents) status = 'EXCEEDED';
  else if (usedCents * 100 >= budget.alertThreshold * limitCents) status = 'NEAR_LIMIT';

  return {
    id: budget.id,
    categoryId: budget.categoryId,
    category: budget.category
      ? { id: budget.category.id, name: budget.category.name, type: budget.category.type }
      : undefined,
    limitAmount,
    periodMonth: budget.periodMonth,
    month: budget.periodMonth.slice(0, 7),
    alertThreshold: budget.alertThreshold,
    usedAmount,
    remainingAmount,
    usedPercent,
    status,
    createdAt: budget.createdAt,
    updatedAt: budget.updatedAt,
  };
};

/**
 * Evaluasi peringatan anggaran (REQ-BDG-5..7).
 * @returns {Promise<null | {status: 'NEAR_LIMIT'|'EXCEEDED', ...}>}
 *  - null bila tidak ada anggaran untuk kategori/bulan tsb atau pemakaian masih aman
 *  - peringatan tidak pernah menghalangi penyimpanan transaksi
 */
const evaluateBudgetAlert = async (userId, categoryId, dateStr, transaction) => {
  const budget = await Budget.findOne({
    where: { userId, categoryId, periodMonth: firstOfMonth(dateStr) },
    transaction,
  });
  if (!budget) return null;

  const usedAmount = await getCategoryMonthSpending(userId, categoryId, dateStr, transaction);
  const limitCents = toCents(budget.limitAmount);
  const usedCents = toCents(usedAmount);

  let status = null;
  if (usedCents > limitCents) status = 'EXCEEDED';
  else if (usedCents * 100 >= budget.alertThreshold * limitCents) status = 'NEAR_LIMIT';
  if (!status) return null;

  const category = await Category.findByPk(categoryId, { transaction });

  return {
    budgetId: budget.id,
    categoryId,
    categoryName: category ? category.name : null,
    periodMonth: budget.periodMonth,
    status,
    usedPercent: Math.floor((usedCents * 100) / limitCents),
    alertThreshold: budget.alertThreshold,
    limitAmount: toNumber(budget.limitAmount),
    usedAmount,
  };
};

const notFound = () => new AppError(404, 'Anggaran tidak ditemukan', 'BUDGET_NOT_FOUND');

const duplicateError = () =>
  new AppError(
    409,
    'Anggaran untuk kategori dan bulan tersebut sudah ada',
    'BUDGET_ALREADY_EXISTS',
    [{ field: 'categoryId', message: 'Anggaran untuk kategori dan bulan ini sudah dibuat' }]
  );

// REQ-BDG-3..4: daftar anggaran beserta terpakai, sisa, persentase, dan status
const list = async (userId, { month } = {}) => {
  const resolvedMonth = month || currentMonthStr();
  const periodMonth = firstOfMonth(resolvedMonth);
  const nextMonth = firstOfNextMonth(resolvedMonth);

  const [budgets, spendingRows] = await Promise.all([
    Budget.findAll({
      where: { userId, periodMonth },
      include: INCLUDE,
      order: [[{ model: Category, as: 'category' }, 'name', 'ASC'], ['id', 'ASC']],
    }),
    sequelize.query(
      `SELECT category_id, COALESCE(SUM(amount), 0)::text AS total
       FROM transactions
       WHERE user_id = :userId
         AND type = 'EXPENSE'
         AND trx_date >= :periodMonth
         AND trx_date < :nextMonth
       GROUP BY category_id`,
      { type: 'SELECT', replacements: { userId, periodMonth, nextMonth } }
    ),
  ]);

  const spendingMap = new Map(spendingRows.map((r) => [r.category_id, toNumber(r.total)]));
  const items = budgets.map((b) => computeBudgetProgress(b, spendingMap.get(b.categoryId) ?? 0));

  return { month: resolvedMonth, periodMonth, budgets: items };
};

// REQ-BDG-1..2: buat anggaran khusus kategori pengeluaran, unik per (user, kategori, bulan)
const create = async (userId, { categoryId, limitAmount, periodMonth, alertThreshold }) => {
  const category = await findOwnedCategory(userId, categoryId);
  if (category.type !== 'EXPENSE') {
    throw new AppError(
      400,
      'Anggaran hanya dapat dibuat untuk kategori pengeluaran',
      'CATEGORY_TYPE_MISMATCH',
      [{ field: 'categoryId', message: 'Pilih kategori bertipe pengeluaran (EXPENSE)' }]
    );
  }

  const existing = await Budget.findOne({ where: { userId, categoryId, periodMonth } });
  if (existing) throw duplicateError();

  let budget;
  try {
    budget = await Budget.create({ userId, categoryId, limitAmount, periodMonth, alertThreshold });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw duplicateError();
    throw err;
  }

  budget.category = category;
  const usedAmount = await getCategoryMonthSpending(userId, categoryId, periodMonth);
  return computeBudgetProgress(budget, usedAmount);
};

// REQ-BDG-8: ubah batas atau ambang peringatan
const update = async (userId, id, changes) => {
  const budget = await Budget.findOne({ where: { id, userId }, include: INCLUDE });
  if (!budget) throw notFound();

  await budget.update(changes);
  const usedAmount = await getCategoryMonthSpending(userId, budget.categoryId, budget.periodMonth);
  return computeBudgetProgress(budget, usedAmount);
};

// REQ-BDG-8: hapus anggaran
const remove = async (userId, id) => {
  const budget = await Budget.findOne({ where: { id, userId } });
  if (!budget) throw notFound();
  await budget.destroy();
};

module.exports = {
  getCategoryMonthSpending,
  computeBudgetProgress,
  evaluateBudgetAlert,
  list,
  create,
  update,
  remove,
};
