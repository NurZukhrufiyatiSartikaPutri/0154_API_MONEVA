const { Op } = require('sequelize');
const { sequelize, Transaction, MoneySource, Category } = require('../models');
const { findOwnedSource, findOwnedCategory } = require('./lookup');
const { ensureSufficientBalance } = require('./balance.service');
const { evaluateBudgetAlert } = require('./budget.service');
const { toNumber, toCents } = require('../utils/money');
const AppError = require('../utils/AppError');

const INCLUDE = [
  { model: MoneySource, as: 'source', attributes: ['id', 'name', 'type'] },
  { model: Category, as: 'category', attributes: ['id', 'name', 'type'] },
];

const serializeTransaction = (t) => ({
  id: t.id,
  type: t.type,
  amount: toNumber(t.amount),
  trxDate: t.trxDate,
  note: t.note,
  sourceId: t.sourceId,
  categoryId: t.categoryId,
  transferId: t.transferId,
  source: t.source ? { id: t.source.id, name: t.source.name, type: t.source.type } : undefined,
  category: t.category
    ? { id: t.category.id, name: t.category.name, type: t.category.type }
    : undefined,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

const loadSerialized = async (userId, id, transaction) => {
  const trx = await Transaction.findOne({ where: { id, userId }, include: INCLUDE, transaction });
  return serializeTransaction(trx);
};

const notFound = () =>
  new AppError(404, 'Transaksi tidak ditemukan', 'TRANSACTION_NOT_FOUND');

// Escape karakter wildcard LIKE agar pencarian bersifat literal
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// Kategori harus bertipe sama dengan transaksi (pemasukan <-> kategori INCOME)
const ensureCategoryMatchesType = (category, type) => {
  if (category.type !== type) {
    throw new AppError(
      400,
      'Tipe kategori tidak sesuai dengan tipe transaksi',
      'CATEGORY_TYPE_MISMATCH',
      [{ field: 'categoryId', message: 'Tipe kategori tidak sesuai dengan tipe transaksi' }]
    );
  }
};

const ensureSourceActive = (source) => {
  if (!source.isActive) {
    throw new AppError(
      409,
      'Sumber uang sudah diarsipkan dan tidak dapat dipakai untuk transaksi baru',
      'SOURCE_INACTIVE',
      [{ field: 'sourceId', message: 'Sumber uang sudah diarsipkan' }]
    );
  }
};

// Transaksi biaya admin dibuat/diubah/dihapus bersama transfer (REQ-TRF-8)
const ensureNotTransferFee = (trx) => {
  if (trx.transferId) {
    throw new AppError(
      409,
      'Transaksi biaya admin dikelola melalui transfer terkait',
      'TRANSFER_FEE_TRANSACTION'
    );
  }
};

// REQ-TRX-6/7/10: riwayat terbaru lebih dulu + filter + pencarian catatan + paginasi
const list = async (userId, query) => {
  const { from, to, sourceId, categoryId, type, search, page, limit } = query;

  const where = { userId };
  if (from || to) {
    where.trxDate = {
      ...(from ? { [Op.gte]: from } : {}),
      ...(to ? { [Op.lte]: to } : {}),
    };
  }
  if (sourceId) where.sourceId = sourceId;
  if (categoryId) where.categoryId = categoryId;
  if (type) where.type = type;
  if (search) where.note = { [Op.iLike]: `%${escapeLike(search)}%` };

  const { rows, count } = await Transaction.findAndCountAll({
    where,
    include: INCLUDE,
    order: [
      ['trxDate', 'DESC'],
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    items: rows.map(serializeTransaction),
    pagination: { page, limit, totalItems: count, totalPages: Math.ceil(count / limit) },
  };
};

const create = async (userId, body) => {
  const { type, amount, sourceId, categoryId, trxDate, note, confirmOverdraft } = body;

  return sequelize.transaction(async (transaction) => {
    // Kunci baris sumber uang agar pengecekan saldo dan penyimpanan konsisten
    const source = await findOwnedSource(userId, sourceId, { transaction, lock: true });
    ensureSourceActive(source);
    const category = await findOwnedCategory(userId, categoryId, { transaction });
    ensureCategoryMatchesType(category, type);

    if (type === 'EXPENSE') {
      await ensureSufficientBalance({ userId, sourceId, amount, confirmOverdraft, transaction });
    }

    const trx = await Transaction.create(
      { userId, sourceId, categoryId, type, amount, trxDate, note: note ?? null },
      { transaction }
    );

    const budgetAlert =
      type === 'EXPENSE' ? await evaluateBudgetAlert(userId, categoryId, trxDate, transaction) : null;

    return { data: await loadSerialized(userId, trx.id, transaction), budgetAlert };
  });
};

const update = async (userId, id, body) => {
  return sequelize.transaction(async (transaction) => {
    const trx = await Transaction.findOne({ where: { id, userId }, transaction });
    if (!trx) throw notFound();
    ensureNotTransferFee(trx);

    const merged = {
      type: body.type ?? trx.type,
      amount: body.amount ?? toNumber(trx.amount),
      sourceId: body.sourceId ?? trx.sourceId,
      categoryId: body.categoryId ?? trx.categoryId,
      trxDate: body.trxDate ?? trx.trxDate,
      note: body.note === undefined ? trx.note : body.note,
    };

    const sourceChanged = merged.sourceId !== trx.sourceId;
    const source = await findOwnedSource(userId, merged.sourceId, { transaction, lock: true });
    if (sourceChanged) ensureSourceActive(source);

    const category = await findOwnedCategory(userId, merged.categoryId, { transaction });
    ensureCategoryMatchesType(category, merged.type);

    // Cek saldo hanya bila pengeluaran bertambah berat (baru jadi pengeluaran, nominal naik, atau pindah sumber)
    const needsBalanceCheck =
      merged.type === 'EXPENSE' &&
      (trx.type !== 'EXPENSE' || sourceChanged || toCents(merged.amount) > toCents(trx.amount));
    if (needsBalanceCheck) {
      await ensureSufficientBalance({
        userId,
        sourceId: merged.sourceId,
        amount: merged.amount,
        excludeTransactionId: trx.id,
        confirmOverdraft: body.confirmOverdraft,
        transaction,
      });
    }

    await trx.update(merged, { transaction });

    const budgetAlert =
      merged.type === 'EXPENSE'
        ? await evaluateBudgetAlert(userId, merged.categoryId, merged.trxDate, transaction)
        : null;

    return { data: await loadSerialized(userId, trx.id, transaction), budgetAlert };
  });
};

const remove = async (userId, id) => {
  return sequelize.transaction(async (transaction) => {
    const trx = await Transaction.findOne({ where: { id, userId }, transaction });
    if (!trx) throw notFound();
    ensureNotTransferFee(trx);

    const { type, categoryId, trxDate } = trx;
    await trx.destroy({ transaction });

    // Status anggaran dihitung ulang setelah pengeluaran dihapus (REQ-BDG-7)
    const budgetAlert =
      type === 'EXPENSE' ? await evaluateBudgetAlert(userId, categoryId, trxDate, transaction) : null;

    return { budgetAlert };
  });
};

module.exports = { list, create, update, remove };
