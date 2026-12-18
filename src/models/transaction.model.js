const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Transaction = sequelize.define(
  'Transaction',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    sourceId: { type: DataTypes.UUID, allowNull: false },
    categoryId: { type: DataTypes.UUID, allowNull: false },
    // Terisi hanya untuk pengeluaran biaya admin transfer (REQ-TRF-8)
    transferId: { type: DataTypes.UUID, allowNull: true },
    type: {
      type: DataTypes.ENUM('INCOME', 'EXPENSE'),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    trxDate: { type: DataTypes.DATEONLY, allowNull: false },
    note: { type: DataTypes.STRING(255), allowNull: true },
  },
  {
    tableName: 'transactions',
    timestamps: true,
    indexes: [
      { name: 'idx_transactions_user_date', fields: ['user_id', 'trx_date'] },
      { name: 'idx_transactions_source', fields: ['source_id'] },
      { name: 'idx_transactions_category', fields: ['category_id'] },
      // Satu transfer paling banyak punya satu transaksi biaya admin (kardinalitas 1 : 0..1)
      { name: 'uq_transactions_transfer', unique: true, fields: ['transfer_id'] },
    ],
  }
);

module.exports = Transaction;
