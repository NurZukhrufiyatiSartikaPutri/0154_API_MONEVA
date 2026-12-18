const { sequelize } = require('../config/database');
const User = require('./user.model');
const MoneySource = require('./moneySource.model');
const Category = require('./category.model');
const Transaction = require('./transaction.model');
const Transfer = require('./transfer.model');
const Budget = require('./budget.model');
const SavingsGoal = require('./savingsGoal.model');
const SavingsContribution = require('./savingsContribution.model');

/**
 * Relasi sesuai RAT (SRS v0.6 Bab 6.4).
 * Semua foreign key memakai ON DELETE RESTRICT agar riwayat tidak hilang,
 * kecuali savings_contributions.goal_id yang ON DELETE CASCADE (REQ-SAV-8).
 * ON UPDATE CASCADE dipakai untuk menjaga konsistensi key.
 */
const restrict = (foreignKey, as) => ({
  foreignKey: { name: foreignKey, allowNull: false },
  as,
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE',
});

// users 1 : 0..N <anak>
User.hasMany(MoneySource, restrict('userId', 'moneySources'));
MoneySource.belongsTo(User, restrict('userId', 'user'));

User.hasMany(Category, restrict('userId', 'categories'));
Category.belongsTo(User, restrict('userId', 'user'));

User.hasMany(Transaction, restrict('userId', 'transactions'));
Transaction.belongsTo(User, restrict('userId', 'user'));

User.hasMany(Transfer, restrict('userId', 'transfers'));
Transfer.belongsTo(User, restrict('userId', 'user'));

User.hasMany(Budget, restrict('userId', 'budgets'));
Budget.belongsTo(User, restrict('userId', 'user'));

User.hasMany(SavingsGoal, restrict('userId', 'savingsGoals'));
SavingsGoal.belongsTo(User, restrict('userId', 'user'));

User.hasMany(SavingsContribution, restrict('userId', 'savingsContributions'));
SavingsContribution.belongsTo(User, restrict('userId', 'user'));

// money_sources 1 : 0..N transactions / transfers (asal & tujuan)
MoneySource.hasMany(Transaction, restrict('sourceId', 'transactions'));
Transaction.belongsTo(MoneySource, restrict('sourceId', 'source'));

MoneySource.hasMany(Transfer, restrict('fromSourceId', 'outgoingTransfers'));
Transfer.belongsTo(MoneySource, restrict('fromSourceId', 'fromSource'));

MoneySource.hasMany(Transfer, restrict('toSourceId', 'incomingTransfers'));
Transfer.belongsTo(MoneySource, restrict('toSourceId', 'toSource'));

// categories 1 : 0..N transactions / budgets
Category.hasMany(Transaction, restrict('categoryId', 'transactions'));
Transaction.belongsTo(Category, restrict('categoryId', 'category'));

Category.hasMany(Budget, restrict('categoryId', 'budgets'));
Budget.belongsTo(Category, restrict('categoryId', 'category'));

// transfers 1 : 0..1 transactions (biaya admin); transfer_id boleh NULL
Transfer.hasOne(Transaction, {
  foreignKey: { name: 'transferId', allowNull: true },
  as: 'feeTransaction',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE',
});
Transaction.belongsTo(Transfer, {
  foreignKey: { name: 'transferId', allowNull: true },
  as: 'transfer',
  onDelete: 'RESTRICT',
  onUpdate: 'CASCADE',
});

// savings_goals 1 : 0..N savings_contributions (ON DELETE CASCADE)
SavingsGoal.hasMany(SavingsContribution, {
  foreignKey: { name: 'goalId', allowNull: false },
  as: 'contributions',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
SavingsContribution.belongsTo(SavingsGoal, {
  foreignKey: { name: 'goalId', allowNull: false },
  as: 'goal',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

module.exports = {
  sequelize,
  User,
  MoneySource,
  Category,
  Transaction,
  Transfer,
  Budget,
  SavingsGoal,
  SavingsContribution,
};
