const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Transfer = sequelize.define(
  'Transfer',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    fromSourceId: { type: DataTypes.UUID, allowNull: false },
    toSourceId: { type: DataTypes.UUID, allowNull: false },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    adminFee: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
    transferDate: { type: DataTypes.DATEONLY, allowNull: false },
    note: { type: DataTypes.STRING(255), allowNull: true },
  },
  {
    tableName: 'transfers',
    timestamps: true,
    indexes: [
      { name: 'idx_transfers_user_date', fields: ['user_id', 'transfer_date'] },
      { name: 'idx_transfers_from_source', fields: ['from_source_id'] },
      { name: 'idx_transfers_to_source', fields: ['to_source_id'] },
    ],
  }
);

module.exports = Transfer;
