const sourceService = require('./source.service');
const reportService = require('./report.service');
const budgetService = require('./budget.service');
const transactionService = require('./transaction.service');
const savingsService = require('./savings.service');
const { currentMonthStr, firstOfMonth, lastOfMonth } = require('../utils/date');

// REQ-DSH-1..4, 6: ringkasan cepat kondisi keuangan pengguna untuk halaman utama
const getDashboard = async (userId) => {
  const month = currentMonthStr();
  const from = firstOfMonth(month);
  const to = lastOfMonth(month);

  const [sourceData, summaryData, budgetData, recentData, savingsData] = await Promise.all([
    sourceService.list(userId, { includeInactive: false }),
    reportService.getSummary(userId, { from, to }),
    budgetService.list(userId, { month }),
    transactionService.list(userId, { page: 1, limit: 5 }),
    savingsService.list(userId),
  ]);

  const budgetAlerts = budgetData.budgets.filter(
    (b) => b.status === 'NEAR_LIMIT' || b.status === 'EXCEEDED'
  );
  const activeSavingsGoals = savingsData.goals.filter((g) => g.status === 'Berjalan');

  return {
    totalBalance: sourceData.totalBalance,
    sources: sourceData.sources,
    monthlySummary: {
      month,
      totalIncome: summaryData.totalIncome,
      totalExpense: summaryData.totalExpense,
      netCashflow: summaryData.netCashflow,
    },
    budgetAlerts,
    recentTransactions: recentData.items,
    activeSavingsGoals,
  };
};

module.exports = { getDashboard };
