const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Budget = sequelize.define(
  'Budget',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    categoryId: { type: DataTypes.UUID, allowNull: false },
    limitAmount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    // Selalu tanggal 1 pada bulan anggaran, format YYYY-MM-01
    periodMonth: { type: DataTypes.DATEONLY, allowNull: false },
    alertThreshold: {
      type: DataTypes.SMALLINT,
      allowNull: false,
      defaultValue: 80,
      validate: { min: 1, max: 100 },
    },
  },
  {
    tableName: 'budgets',
    timestamps: true,
    indexes: [
      // Satu anggaran per kategori per bulan (REQ-BDG-2)
      {
        name: 'uq_budgets_user_category_period',
        unique: true,
        fields: ['user_id', 'category_id', 'period_month'],
      },
    ],
  }
);

module.exports = Budget;
