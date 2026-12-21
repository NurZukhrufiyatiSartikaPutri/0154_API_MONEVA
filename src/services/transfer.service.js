const { Op } = require('sequelize');
const { sequelize, Transfer, MoneySource, Transaction, Category } = require('../models');
const { findOwnedSource } = require('./lookup');
const { ensureSufficientBalance } = require('./balance.service');
const { toNumber, toCents, fromCents } = require('../utils/money');
const AppError = require('../utils/AppError');

const INCLUDE = [
  { model: MoneySource, as: 'fromSource', attributes: ['id', 'name', 'type'] },
  { model: MoneySource, as: 'toSource', attributes: ['id', 'name', 'type'] },
  { model: Transaction, as: 'feeTransaction', attributes: ['id', 'amount', 'categoryId', 'sourceId'] },
];

const serializeTransfer = (t) => ({
  id: t.id,
  fromSourceId: t.fromSourceId,
  toSourceId: t.toSourceId,
  amount: toNumber(t.amount),
  adminFee: toNumber(t.adminFee),
  totalDebit: fromCents(toCents(t.amount) + toCents(t.adminFee)),
  transferDate: t.transferDate,
  note: t.note,
  fromSource: t.fromSource
    ? { id: t.fromSource.id, name: t.fromSource.name, type: t.fromSource.type }
    : undefined,
  toSource: t.toSource
    ? { id: t.toSource.id, name: t.toSource.name, type: t.toSource.type }
    : undefined,
  feeTransactionId: t.feeTransaction ? t.feeTransaction.id : null,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

const loadSerialized = async (userId, id, transaction) => {
  const row = await Transfer.findOne({ where: { id, userId }, include: INCLUDE, transaction });
  return serializeTransfer(row);
};

const notFound = () => new AppError(404, 'Transfer tidak ditemukan', 'TRANSFER_NOT_FOUND');

const sameSourceError = () =>
  new AppError(400, 'Sumber uang asal dan tujuan harus berbeda', 'SAME_SOURCE', [
    { field: 'toSourceId', message: 'Sumber uang asal dan tujuan harus berbeda' },
  ]);

const buildFeeNote = (note) => {
  const raw = note ? `Biaya admin transfer: ${note}` : 'Biaya admin transfer';
  return raw.slice(0, 255);
};

const ensureSourceActive = (source, field) => {
  if (!source.isActive) {
    throw new AppError(
      409,
      'Sumber uang sudah diarsipkan dan tidak dapat dipakai untuk transfer',
      'SOURCE_INACTIVE',
      [{ field, message: 'Sumber uang sudah diarsipkan' }]
    );
  }
};

// Kunci sumber uang secara berurutan berdasarkan UUID agar bebas deadlock
const lockSourcesOrdered = async (userId, checks, transaction) => {
  const uniqueMap = new Map();
  for (const c of checks) {
    if (!uniqueMap.has(c.id)) uniqueMap.set(c.id, c.field);
  }
  const orderedIds = Array.from(uniqueMap.keys()).sort();
  const locked = new Map();
  for (const id of orderedIds) {
    const source = await findOwnedSource(userId, id, {
      transaction,
      lock: true,
      field: uniqueMap.get(id),
    });
    locked.set(id, source);
  }
  return locked;
};

// Cari kategori EXPENSE 'Biaya Admin', fallback ke 'Lainnya', atau buat baru bila tidak ada
const resolveAdminFeeCategory = async (userId, transaction) => {
  let category = await Category.findOne({
    where: { userId, type: 'EXPENSE', name: 'Biaya Admin' },
    transaction,
  });
  if (!category) {
    category = await Category.findOne({
      where: { userId, type: 'EXPENSE', name: 'Lainnya' },
      transaction,
    });
  }
  if (!category) {
    category = await Category.create(
      { userId, type: 'EXPENSE', name: 'Biaya Admin', isDefault: true },
      { transaction }
    );
  }
  return category;
};

// REQ-TRF-7: riwayat transfer terbaru lebih dulu + filter periode & sumber uang + paginasi
const list = async (userId, query) => {
  const { from, to, sourceId, page, limit } = query;

  const where = { userId };
  if (from || to) {
    where.transferDate = {
      ...(from ? { [Op.gte]: from } : {}),
      ...(to ? { [Op.lte]: to } : {}),
    };
  }
  if (sourceId) {
    where[Op.or] = [{ fromSourceId: sourceId }, { toSourceId: sourceId }];
  }

  const { rows, count } = await Transfer.findAndCountAll({
    where,
    include: INCLUDE,
    order: [
      ['transferDate', 'DESC'],
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    items: rows.map(serializeTransfer),
    pagination: { page, limit, totalItems: count, totalPages: Math.ceil(count / limit) },
  };
};

// REQ-TRF-1..5 & 8: transfer atomik dalam satu Sequelize transaction
const create = async (userId, body) => {
  const { fromSourceId, toSourceId, amount, adminFee, transferDate, note, confirmOverdraft } = body;
  if (fromSourceId === toSourceId) throw sameSourceError();

  return sequelize.transaction(async (transaction) => {
    const locked = await lockSourcesOrdered(
      userId,
      [
        { id: fromSourceId, field: 'fromSourceId' },
        { id: toSourceId, field: 'toSourceId' },
      ],
      transaction
    );

    ensureSourceActive(locked.get(fromSourceId), 'fromSourceId');
    ensureSourceActive(locked.get(toSourceId), 'toSourceId');

    const totalDebit = fromCents(toCents(amount) + toCents(adminFee));
    await ensureSufficientBalance({
      userId,
      sourceId: fromSourceId,
      amount: totalDebit,
      confirmOverdraft,
      transaction,
      extraDetails: { transferAmount: amount, adminFee },
    });

    const transfer = await Transfer.create(
      { userId, fromSourceId, toSourceId, amount, adminFee, transferDate, note: note ?? null },
      { transaction }
    );

    if (toCents(adminFee) > 0) {
      const feeCategory = await resolveAdminFeeCategory(userId, transaction);
      await Transaction.create(
        {
          userId,
          sourceId: fromSourceId,
          categoryId: feeCategory.id,
          transferId: transfer.id,
          type: 'EXPENSE',
          amount: adminFee,
          trxDate: transferDate,
          note: buildFeeNote(transfer.note),
        },
        { transaction }
      );
    }

    return loadSerialized(userId, transfer.id, transaction);
  });
};

// REQ-TRF-7 & 8: ubah transfer secara atomik dan sinkronkan transaksi biaya admin terkait
const update = async (userId, id, body) => {
  return sequelize.transaction(async (transaction) => {
    const transfer = await Transfer.findOne({ where: { id, userId }, transaction });
    if (!transfer) throw notFound();

    const merged = {
      fromSourceId: body.fromSourceId ?? transfer.fromSourceId,
      toSourceId: body.toSourceId ?? transfer.toSourceId,
      amount: body.amount ?? toNumber(transfer.amount),
      adminFee: body.adminFee ?? toNumber(transfer.adminFee),
      transferDate: body.transferDate ?? transfer.transferDate,
      note: body.note === undefined ? transfer.note : body.note,
    };

    if (merged.fromSourceId === merged.toSourceId) throw sameSourceError();

    const fromChanged = merged.fromSourceId !== transfer.fromSourceId;
    const toChanged = merged.toSourceId !== transfer.toSourceId;

    const locked = await lockSourcesOrdered(
      userId,
      [
        { id: transfer.fromSourceId, field: 'fromSourceId' },
        { id: transfer.toSourceId, field: 'toSourceId' },
        { id: merged.fromSourceId, field: 'fromSourceId' },
        { id: merged.toSourceId, field: 'toSourceId' },
      ],
      transaction
    );

    if (fromChanged) ensureSourceActive(locked.get(merged.fromSourceId), 'fromSourceId');
    if (toChanged) ensureSourceActive(locked.get(merged.toSourceId), 'toSourceId');

    const oldTotalCents = toCents(transfer.amount) + toCents(transfer.adminFee);
    const newTotalCents = toCents(merged.amount) + toCents(merged.adminFee);

    if (fromChanged || newTotalCents > oldTotalCents) {
      await ensureSufficientBalance({
        userId,
        sourceId: merged.fromSourceId,
        amount: fromCents(newTotalCents),
        excludeTransferId: transfer.id,
        confirmOverdraft: body.confirmOverdraft,
        transaction,
        extraDetails: { transferAmount: merged.amount, adminFee: merged.adminFee },
      });
    }

    await transfer.update(merged, { transaction });

    const existingFee = await Transaction.findOne({
      where: { userId, transferId: transfer.id },
      transaction,
    });

    if (toCents(merged.adminFee) > 0) {
      if (existingFee) {
        await existingFee.update(
          {
            sourceId: merged.fromSourceId,
            amount: merged.adminFee,
            trxDate: merged.transferDate,
            note: buildFeeNote(merged.note),
          },
          { transaction }
        );
      } else {
        const feeCategory = await resolveAdminFeeCategory(userId, transaction);
        await Transaction.create(
          {
            userId,
            sourceId: merged.fromSourceId,
            categoryId: feeCategory.id,
            transferId: transfer.id,
            type: 'EXPENSE',
            amount: merged.adminFee,
            trxDate: merged.transferDate,
            note: buildFeeNote(merged.note),
          },
          { transaction }
        );
      }
    } else if (existingFee) {
      await existingFee.destroy({ transaction });
    }

    return loadSerialized(userId, transfer.id, transaction);
  });
};

// REQ-TRF-4 & 7: hapus biaya admin lebih dulu karena FK ON DELETE RESTRICT, lalu hapus transfer
const remove = async (userId, id) => {
  return sequelize.transaction(async (transaction) => {
    const transfer = await Transfer.findOne({ where: { id, userId }, transaction });
    if (!transfer) throw notFound();

    await Transaction.destroy({ where: { userId, transferId: transfer.id }, transaction });
    await transfer.destroy({ transaction });
  });
};

module.exports = { list, create, update, remove };
