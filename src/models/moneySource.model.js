const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MoneySource = sequelize.define(
  'MoneySource',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: { notEmpty: true },
    },
    type: {
      type: DataTypes.ENUM('BANK', 'EWALLET', 'CASH'),
      allowNull: false,
    },
    initialBalance: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  {
    tableName: 'money_sources',
    timestamps: true,
    indexes: [
      // Nama sumber uang unik per pengguna (REQ-SRC-4)
      { name: 'uq_money_sources_user_name', unique: true, fields: ['user_id', 'name'] },
    ],
  }
);

module.exports = MoneySource;
