const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SavingsContribution = sequelize.define(
  'SavingsContribution',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    goalId: { type: DataTypes.UUID, allowNull: false },
    userId: { type: DataTypes.UUID, allowNull: false },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    contributionDate: { type: DataTypes.DATEONLY, allowNull: false },
    note: { type: DataTypes.STRING(255), allowNull: true },
  },
  {
    tableName: 'savings_contributions',
    timestamps: true,
    indexes: [
      { name: 'idx_savings_contributions_goal', fields: ['goal_id'] },
      { name: 'idx_savings_contributions_user', fields: ['user_id'] },
    ],
  }
);

module.exports = SavingsContribution;
