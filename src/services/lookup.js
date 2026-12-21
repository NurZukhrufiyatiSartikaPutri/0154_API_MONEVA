const { MoneySource, Category } = require('../models');
const AppError = require('../utils/AppError');

/**
 * Pencarian data milik pengguna. Semua query selalu dibatasi user_id dari token,
 * sehingga data pengguna lain tidak pernah terjangkau (REQ-AUTH-8).
 */
const findOwnedSource = async (
  userId,
  id,
  { transaction, lock = false, field = 'sourceId' } = {}
) => {
  const source = await MoneySource.findOne({
    where: { id, userId },
    transaction,
    lock: lock && transaction ? transaction.LOCK.UPDATE : undefined,
  });
  if (!source) {
    throw new AppError(404, 'Sumber uang tidak ditemukan', 'SOURCE_NOT_FOUND', [
      { field, message: 'Sumber uang tidak ditemukan' },
    ]);
  }
  return source;
};

const findOwnedCategory = async (userId, id, { transaction, field = 'categoryId' } = {}) => {
  const category = await Category.findOne({ where: { id, userId }, transaction });
  if (!category) {
    throw new AppError(404, 'Kategori tidak ditemukan', 'CATEGORY_NOT_FOUND', [
      { field, message: 'Kategori tidak ditemukan' },
    ]);
  }
  return category;
};

module.exports = { findOwnedSource, findOwnedCategory };
