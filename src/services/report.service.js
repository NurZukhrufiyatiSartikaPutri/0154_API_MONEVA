const { sequelize } = require('../models');
const { findOwnedSource } = require('./lookup');
const { toNumber, toCents, fromCents } = require('../utils/money');
const { todayStr, firstOfMonth, lastOfMonth } = require('../utils/date');
const AppError = require('../utils/AppError');

// Whitelist ekspresi SQL untuk pengelompokan tren (aman dari SQL injection)
const TREND_PERIOD_SQL = {
  day: "TO_CHAR(t.trx_date, 'YYYY-MM-DD')",
  week: "TO_CHAR(DATE_TRUNC('week', t.trx_date::timestamp)::date, 'YYYY-MM-DD')",
  month: "TO_CHAR(t.trx_date, 'YYYY-MM')",
};

// Default periode: bulan berjalan. Jika hanya salah satu batas diisi, lengkapi ke awal/akhir bulannya.
const resolvePeriod = (from, to) => {
  const today = todayStr();
  let resolvedFrom = from;
  let resolvedTo = to;

  if (!resolvedFrom && !resolvedTo) {
    resolvedFrom = firstOfMonth(today);
    resolvedTo = lastOfMonth(today);
  } else if (resolvedFrom && !resolvedTo) {
    resolvedTo = lastOfMonth(resolvedFrom);
  } else if (!resolvedFrom && resolvedTo) {
    resolvedFrom = firstOfMonth(resolvedTo);
  }

  if (resolvedFrom > resolvedTo) {
    throw new AppError(400, 'Tanggal awal tidak boleh setelah tanggal akhir', 'VALIDATION_ERROR', [
      { field: 'from', message: 'Tanggal awal tidak boleh setelah tanggal akhir' },
    ]);
  }
  return { from: resolvedFrom, to: resolvedTo };
};

const prepareFilters = async (userId, { from, to, sourceId }) => {
  const period = resolvePeriod(from, to);
  if (sourceId) {
    await findOwnedSource(userId, sourceId);
  }
  const replacements = { userId, from: period.from, to: period.to };
  let sourceFilter = '';
  if (sourceId) {
    sourceFilter = 'AND t.source_id = :sourceId';
    replacements.sourceId = sourceId;
  }
  return { period, sourceId: sourceId ?? null, sourceFilter, replacements };
};

// REQ-RPT-1, 4..7: hanya agregasi tabel transactions (transfer & tabungan tidak dihitung)
const getSummary = async (userId, query = {}) => {
  const { period, sourceId, sourceFilter, replacements } = await prepareFilters(userId, query);

  const [row] = await sequelize.query(
    `SELECT
       COALESCE(SUM(CASE WHEN t.type = 'INCOME' THEN t.amount ELSE 0 END), 0)::text AS total_income,
       COALESCE(SUM(CASE WHEN t.type = 'EXPENSE' THEN t.amount ELSE 0 END), 0)::text AS total_expense,
       COUNT(*)::int AS transaction_count
     FROM transactions t
     WHERE t.user_id = :userId
       AND t.trx_date >= :from
       AND t.trx_date <= :to
       ${sourceFilter}`,
    { type: 'SELECT', replacements }
  );

  const totalIncome = toNumber(row.total_income);
  const totalExpense = toNumber(row.total_expense);
  const netCashflow = fromCents(toCents(totalIncome) - toCents(totalExpense));
  const transactionCount = row.transaction_count;

  return {
    period,
    sourceId,
    totalIncome,
    totalExpense,
    netCashflow,
    transactionCount,
    isEmpty: transactionCount === 0,
  };
};

// REQ-RPT-2, 4..7: agregasi per kategori (default EXPENSE untuk diagram lingkaran)
const getByCategory = async (userId, query = {}) => {
  const type = query.type || 'EXPENSE';
  const { period, sourceId, sourceFilter, replacements } = await prepareFilters(userId, query);

  const rows = await sequelize.query(
    `SELECT
       c.id AS category_id,
       c.name AS category_name,
       t.type,
       COALESCE(SUM(t.amount), 0)::text AS total_amount,
       COUNT(*)::int AS transaction_count
     FROM transactions t
     INNER JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = :userId
       AND t.type = :type
       AND t.trx_date >= :from
       AND t.trx_date <= :to
       ${sourceFilter}
     GROUP BY c.id, c.name, t.type
     ORDER BY SUM(t.amount) DESC, c.name ASC`,
    { type: 'SELECT', replacements: { ...replacements, type } }
  );

  const totalCents = rows.reduce((sum, r) => sum + toCents(r.total_amount), 0);
  const items = rows.map((r) => {
    const amountCents = toCents(r.total_amount);
    return {
      categoryId: r.category_id,
      categoryName: r.category_name,
      type: r.type,
      totalAmount: toNumber(r.total_amount),
      percentage: totalCents > 0 ? Math.round((amountCents * 10000) / totalCents) / 100 : 0,
      transactionCount: r.transaction_count,
    };
  });

  return {
    period,
    sourceId,
    type,
    totalAmount: fromCents(totalCents),
    items,
    isEmpty: items.length === 0,
  };
};

// REQ-RPT-3..7: tren pemasukan dan pengeluaran per hari / minggu / bulan
const getTrend = async (userId, query = {}) => {
  const groupBy = query.groupBy || 'day';
  const periodExpr = TREND_PERIOD_SQL[groupBy];
  const { period, sourceId, sourceFilter, replacements } = await prepareFilters(userId, query);

  const rows = await sequelize.query(
    `SELECT
       ${periodExpr} AS period,
       COALESCE(SUM(CASE WHEN t.type = 'INCOME' THEN t.amount ELSE 0 END), 0)::text AS total_income,
       COALESCE(SUM(CASE WHEN t.type = 'EXPENSE' THEN t.amount ELSE 0 END), 0)::text AS total_expense,
       COUNT(*)::int AS transaction_count
     FROM transactions t
     WHERE t.user_id = :userId
       AND t.trx_date >= :from
       AND t.trx_date <= :to
       ${sourceFilter}
     GROUP BY 1
     ORDER BY 1 ASC`,
    { type: 'SELECT', replacements }
  );

  const items = rows.map((r) => {
    const totalIncome = toNumber(r.total_income);
    const totalExpense = toNumber(r.total_expense);
    return {
      period: r.period,
      totalIncome,
      totalExpense,
      netCashflow: fromCents(toCents(totalIncome) - toCents(totalExpense)),
      transactionCount: r.transaction_count,
    };
  });

  return {
    period,
    groupBy,
    sourceId,
    items,
    isEmpty: items.length === 0,
  };
};

module.exports = { getSummary, getByCategory, getTrend };
