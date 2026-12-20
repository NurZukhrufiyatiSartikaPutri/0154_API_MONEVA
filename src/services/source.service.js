const { Op, UniqueConstraintError, fn, col, where } = require('sequelize');
const { MoneySource, Transaction, Transfer } = require('../models');
const { findOwnedSource } = require('./lookup');
const { getBalances } = require('./balance.service');
const { toNumber, toCents, fromCents } = require('../utils/money');
const AppError = require('../utils/AppError');

const serializeSource = (source, currentBalance) => ({
  id: source.id,
  name: source.name,
  type: source.type,
  initialBalance: toNumber(source.initialBalance),
  currentBalance,
  isActive: source.isActive,
  createdAt: source.createdAt,
  updatedAt: source.updatedAt,
});

const duplicateNameError = () =>
  new AppError(409, 'Nama sumber uang sudah dipakai', 'SOURCE_NAME_EXISTS', [
    { field: 'name', message: 'Nama sumber uang sudah dipakai' },
  ]);

// Nama unik per pengguna tanpa membedakan huruf besar/kecil (REQ-SRC-4); sumber yang diarsipkan ikut dihitung
const ensureNameAvailable = async (userId, name, excludeId) => {
  const clauses = [{ userId }, where(fn('lower', col('name')), name.toLowerCase())];
  if (excludeId) clauses.push({ id: { [Op.ne]: excludeId } });
  const existing = await MoneySource.findOne({ where: { [Op.and]: clauses } });
  if (existing) throw duplicateNameError();
};

// REQ-SRC-7: daftar sumber uang + saldo terkini + total saldo gabungan (hanya sumber aktif)
const list = async (userId, { includeInactive = false } = {}) => {
  const sources = await MoneySource.findAll({
    where: { userId, ...(includeInactive ? {} : { isActive: true }) },
    order: [
      ['name', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  const balances = await getBalances(userId, { sourceIds: sources.map((s) => s.id) });

  const items = sources.map((s) => serializeSource(s, balances.get(s.id) ?? 0));
  const totalCents = items
    .filter((s) => s.isActive)
    .reduce((sum, s) => sum + toCents(s.currentBalance), 0);

  return { sources: items, totalBalance: fromCents(totalCents) };
};

const create = async (userId, { name, type, initialBalance }) => {
  await ensureNameAvailable(userId, name);
  try {
    const source = await MoneySource.create({ userId, name, type, initialBalance });
    return serializeSource(source, toNumber(source.initialBalance));
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw duplicateNameError();
    throw err;
  }
};

const update = async (userId, id, changes) => {
  const source = await findOwnedSource(userId, id);
  if (changes.name !== undefined && changes.name.toLowerCase() !== source.name.toLowerCase()) {
    await ensureNameAvailable(userId, changes.name, id);
  }

  try {
    await source.update(changes);
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw duplicateNameError();
    throw err;
  }

  const balances = await getBalances(userId, { sourceIds: [id] });
  return serializeSource(source, balances.get(id) ?? 0);
};

/**
 * REQ-SRC-6: sumber uang yang sudah punya transaksi/transfer tidak dihapus permanen,
 * melainkan diarsipkan (is_active = false). Yang belum pernah dipakai dihapus permanen.
 */
const remove = async (userId, id) => {
  const source = await findOwnedSource(userId, id);

  const [transactionCount, transferCount] = await Promise.all([
    Transaction.count({ where: { userId, sourceId: id } }),
    Transfer.count({
      where: { userId, [Op.or]: [{ fromSourceId: id }, { toSourceId: id }] },
    }),
  ]);

  if (transactionCount > 0 || transferCount > 0) {
    await source.update({ isActive: false });
    return {
      action: 'ARCHIVED',
      message: 'Sumber uang diarsipkan karena sudah memiliki transaksi atau transfer',
    };
  }

  await source.destroy();
  return { action: 'DELETED', message: 'Sumber uang berhasil dihapus' };
};

module.exports = { list, create, update, remove };
