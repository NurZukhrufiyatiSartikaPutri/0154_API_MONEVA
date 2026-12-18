const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SavingsGoal = sequelize.define(
  'SavingsGoal',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: { notEmpty: true },
    },
    targetAmount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    targetDate: { type: DataTypes.DATEONLY, allowNull: true },
  },
  {
    tableName: 'savings_goals',
    timestamps: true,
    indexes: [{ name: 'idx_savings_goals_user', fields: ['user_id'] }],
  }
);

module.exports = SavingsGoal;
