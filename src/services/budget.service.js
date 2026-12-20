const { Op } = require('sequelize');
const { Budget, Category, Transaction } = require('../models');
const { toNumber, toCents } = require('../utils/money');
const { firstOfMonth, firstOfNextMonth } = require('../utils/date');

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

module.exports = { getCategoryMonthSpending, evaluateBudgetAlert };
