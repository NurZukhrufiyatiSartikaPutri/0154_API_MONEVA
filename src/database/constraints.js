/**
 * CHECK constraint tingkat database sesuai SRS v0.6 (A3 & Bab 6.5).
 * Sequelize belum mendukung CHECK pada sync(), jadi diterapkan lewat ALTER TABLE
 * secara idempoten (aman dijalankan berulang kali).
 */
const CHECK_CONSTRAINTS = [
  { table: 'transactions', name: 'chk_transactions_amount_positive', expr: 'amount > 0' },
  { table: 'transfers', name: 'chk_transfers_amount_positive', expr: 'amount > 0' },
  { table: 'transfers', name: 'chk_transfers_admin_fee_non_negative', expr: 'admin_fee >= 0' },
  {
    table: 'transfers',
    name: 'chk_transfers_source_different',
    expr: 'from_source_id <> to_source_id',
  },
  { table: 'budgets', name: 'chk_budgets_limit_positive', expr: 'limit_amount > 0' },
  {
    table: 'budgets',
    name: 'chk_budgets_threshold_range',
    expr: 'alert_threshold BETWEEN 1 AND 100',
  },
  {
    table: 'budgets',
    name: 'chk_budgets_period_first_day',
    expr: 'EXTRACT(DAY FROM period_month) = 1',
  },
  { table: 'savings_goals', name: 'chk_savings_goals_target_positive', expr: 'target_amount > 0' },
  {
    table: 'savings_contributions',
    name: 'chk_savings_contributions_amount_positive',
    expr: 'amount > 0',
  },
];

const applyCheckConstraints = async (sequelize) => {
  const applied = [];
  for (const { table, name, expr } of CHECK_CONSTRAINTS) {
    const [rows] = await sequelize.query('SELECT 1 FROM pg_constraint WHERE conname = :name', {
      replacements: { name },
    });
    if (rows.length === 0) {
      await sequelize.query(`ALTER TABLE "${table}" ADD CONSTRAINT "${name}" CHECK (${expr})`);
      applied.push(name);
    }
  }
  return applied;
};

module.exports = { CHECK_CONSTRAINTS, applyCheckConstraints };
