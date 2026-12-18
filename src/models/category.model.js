const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Category = sequelize.define(
  'Category',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: { notEmpty: true },
    },
    type: {
      type: DataTypes.ENUM('INCOME', 'EXPENSE'),
      allowNull: false,
    },
    isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  {
    tableName: 'categories',
    timestamps: true,
    updatedAt: false, // sesuai Kamus Data: hanya created_at
    indexes: [
      // Nama kategori unik per (pengguna, tipe) (REQ-CAT-3)
      { name: 'uq_categories_user_type_name', unique: true, fields: ['user_id', 'type', 'name'] },
    ],
  }
);

module.exports = Category;
