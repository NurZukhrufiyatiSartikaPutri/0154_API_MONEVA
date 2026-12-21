const { sequelize } = require('../models');
const { toNumber, toCents, fromCents } = require('../utils/money');
const AppError = require('../utils/AppError');

/**
 * Saldo dinamis (REQ-SRC-5), tidak pernah disimpan:
 * saldo awal + SUM(pemasukan) - SUM(pengeluaran) + transfer masuk - transfer keluar.
 * Biaya admin transfer sudah ikut terhitung karena dicatat sebagai transaksi EXPENSE di sumber asal.
 *
 * @param {string} userId
 * @param {object} [options]
 * @param {string[]} [options.sourceIds]            batasi pada sumber uang tertentu
 * @param {string}   [options.excludeTransactionId] abaikan satu transaksi (dipakai saat edit transaksi)
 * @param {string}   [options.excludeTransferId]    abaikan satu transfer beserta biaya adminnya (dipakai saat edit transfer)
 * @param {object}   [options.transaction]          Sequelize transaction
 * @returns {Promise<Map<string, number>>} peta id sumber uang -> saldo saat ini
 */
const getBalances = async (
  userId,
  { sourceIds, excludeTransactionId, excludeTransferId, transaction } = {}
) => {
  const replacements = { userId };
  let sourceFilter = '';
  const trxExcludes = [];
  let transferExclude = '';

  if (sourceIds) {
    if (sourceIds.length === 0) return new Map();
    sourceFilter = 'AND s.id IN (:sourceIds)';
    replacements.sourceIds = sourceIds;
  }
  if (excludeTransactionId) {
    trxExcludes.push('t.id <> :excludeTransactionId');
    replacements.excludeTransactionId = excludeTransactionId;
  }
  if (excludeTransferId) {
    trxExcludes.push('(t.transfer_id IS NULL OR t.transfer_id <> :excludeTransferId)');
    transferExclude = 'AND tr.id <> :excludeTransferId';
    replacements.excludeTransferId = excludeTransferId;
  }
  const trxExcludeSql = trxExcludes.length ? `AND ${trxExcludes.join(' AND ')}` : '';

  const rows = await sequelize.query(
    `SELECT s.id,
       (s.initial_balance
        + COALESCE((SELECT SUM(CASE WHEN t.type = 'INCOME' THEN t.amount ELSE -t.amount END)
                    FROM transactions t WHERE t.source_id = s.id ${trxExcludeSql}), 0)
        + COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.to_source_id = s.id ${transferExclude}), 0)
        - COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.from_source_id = s.id ${transferExclude}), 0)
       )::text AS current_balance
     FROM money_sources s
     WHERE s.user_id = :userId ${sourceFilter}`,
    { type: 'SELECT', replacements, transaction }
  );

  return new Map(rows.map((r) => [r.id, toNumber(r.current_balance)]));
};

const getBalance = async (userId, sourceId, options = {}) => {
  const balances = await getBalances(userId, { ...options, sourceIds: [sourceId] });
  return balances.get(sourceId) ?? 0;
};

/**
 * Pengeluaran/transfer yang melebihi saldo dijawab 409 INSUFFICIENT_BALANCE
 * kecuali klien mengirim confirmOverdraft: true (REQ-TRX-8, REQ-TRF-5).
 */
const ensureSufficientBalance = async ({
  userId,
  sourceId,
  amount,
  excludeTransactionId,
  excludeTransferId,
  confirmOverdraft,
  transaction,
  extraDetails,
}) => {
  if (confirmOverdraft === true) return;

  const currentBalance = await getBalance(userId, sourceId, {
    excludeTransactionId,
    excludeTransferId,
    transaction,
  });
  const shortfallCents = toCents(amount) - toCents(currentBalance);

  if (shortfallCents > 0) {
    throw new AppError(
      409,
      'Nominal melebihi saldo sumber uang. Kirim confirmOverdraft: true untuk tetap melanjutkan.',
      'INSUFFICIENT_BALANCE',
      undefined,
      { currentBalance, amount, shortfall: fromCents(shortfallCents), ...(extraDetails || {}) }
    );
  }
};

module.exports = { getBalances, getBalance, ensureSufficientBalance };
