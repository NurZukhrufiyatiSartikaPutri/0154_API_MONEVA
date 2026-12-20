const { Op, UniqueConstraintError, fn, col, where } = require('sequelize');
const { z } = require('zod');
const { sequelize, Category, Transaction, Budget } = require('../models');
const { findOwnedCategory } = require('./lookup');
const AppError = require('../utils/AppError');

const serializeCategory = (c) => ({
  id: c.id,
  name: c.name,
  type: c.type,
  isDefault: c.isDefault,
  createdAt: c.createdAt,
});

const duplicateNameError = () =>
  new AppError(409, 'Nama kategori sudah dipakai pada tipe yang sama', 'CATEGORY_NAME_EXISTS', [
    { field: 'name', message: 'Nama kategori sudah dipakai pada tipe yang sama' },
  ]);

// REQ-CAT-3: nama unik dalam tipe yang sama (tanpa membedakan huruf besar/kecil)
const ensureNameAvailable = async (userId, type, name, excludeId) => {
  const clauses = [{ userId, type }, where(fn('lower', col('name')), name.toLowerCase())];
  if (excludeId) clauses.push({ id: { [Op.ne]: excludeId } });
  const existing = await Category.findOne({ where: { [Op.and]: clauses } });
  if (existing) throw duplicateNameError();
};

// REQ-CAT-1: kategori bawaan + buatan pengguna, bisa difilter per tipe
const list = async (userId, { type } = {}) => {
  const categories = await Category.findAll({
    where: { userId, ...(type ? { type } : {}) },
    order: [
      ['type', 'ASC'],
      ['name', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  return { categories: categories.map(serializeCategory) };
};

const create = async (userId, { name, type }) => {
  await ensureNameAvailable(userId, type, name);
  try {
    const category = await Category.create({ userId, name, type, isDefault: false });
    return serializeCategory(category);
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw duplicateNameError();
    throw err;
  }
};

const update = async (userId, id, { name }) => {
  const category = await findOwnedCategory(userId, id, { field: 'id' });
  if (name.toLowerCase() !== category.name.toLowerCase()) {
    await ensureNameAvailable(userId, category.type, name, id);
  }
  try {
    await category.update({ name });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw duplicateNameError();
    throw err;
  }
  return serializeCategory(category);
};

/**
 * REQ-CAT-4: kategori yang masih dipakai transaksi/anggaran tidak bisa dihapus (409),
 * kecuali pengguna memilih kategori tujuan (moveToCategoryId) untuk memindahkan datanya.
 */
const remove = async (userId, id, moveToCategoryId) => {
  const category = await findOwnedCategory(userId, id, { field: 'id' });

  const [transactionCount, budgetCount] = await Promise.all([
    Transaction.count({ where: { userId, categoryId: id } }),
    Budget.count({ where: { userId, categoryId: id } }),
  ]);

  if (transactionCount === 0 && budgetCount === 0) {
    await category.destroy();
    return { movedTransactions: 0, movedBudgets: 0 };
  }

  if (!moveToCategoryId) {
    throw new AppError(
      409,
      `Kategori masih dipakai oleh ${transactionCount} transaksi dan ${budgetCount} anggaran. ` +
        'Pilih kategori tujuan (moveToCategoryId) untuk memindahkannya sebelum menghapus.',
      'CATEGORY_IN_USE',
      undefined,
      { transactionCount, budgetCount }
    );
  }

  const parsedTarget = z.uuid().safeParse(moveToCategoryId);
  if (!parsedTarget.success) {
    throw new AppError(400, 'Kategori tujuan tidak valid', 'VALIDATION_ERROR', [
      { field: 'moveToCategoryId', message: 'Kategori tujuan tidak valid' },
    ]);
  }
  if (moveToCategoryId === id) {
    throw new AppError(400, 'Kategori tujuan harus berbeda dari kategori yang dihapus', 'VALIDATION_ERROR', [
      { field: 'moveToCategoryId', message: 'Kategori tujuan harus berbeda' },
    ]);
  }

  const target = await findOwnedCategory(userId, moveToCategoryId, { field: 'moveToCategoryId' });
  if (target.type !== category.type) {
    throw new AppError(400, 'Kategori tujuan harus bertipe sama', 'CATEGORY_TYPE_MISMATCH', [
      { field: 'moveToCategoryId', message: 'Kategori tujuan harus bertipe sama' },
    ]);
  }

  return sequelize.transaction(async (transaction) => {
    // Anggaran dipindah hanya bila tidak bentrok dengan anggaran kategori tujuan di bulan yang sama
    const [sourceBudgets, targetBudgets] = await Promise.all([
      Budget.findAll({ where: { userId, categoryId: id }, transaction }),
      Budget.findAll({ where: { userId, categoryId: target.id }, transaction }),
    ]);
    const targetMonths = new Set(targetBudgets.map((b) => b.periodMonth));
    const conflict = sourceBudgets.find((b) => targetMonths.has(b.periodMonth));
    if (conflict) {
      throw new AppError(
        409,
        `Kategori tujuan sudah memiliki anggaran pada bulan ${conflict.periodMonth.slice(0, 7)}. ` +
          'Hapus salah satu anggaran terlebih dahulu.',
        'BUDGET_CONFLICT',
        undefined,
        { periodMonth: conflict.periodMonth }
      );
    }

    const [movedTransactions] = await Transaction.update(
      { categoryId: target.id },
      { where: { userId, categoryId: id }, transaction }
    );
    const [movedBudgets] = await Budget.update(
      { categoryId: target.id },
      { where: { userId, categoryId: id }, transaction }
    );
    await category.destroy({ transaction });

    return { movedTransactions, movedBudgets };
  });
};

module.exports = { list, create, update, remove };
