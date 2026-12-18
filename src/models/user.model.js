const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: { notEmpty: true },
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    passwordHash: { type: DataTypes.STRING(255), allowNull: false },
  },
  {
    tableName: 'users',
    timestamps: true,
    // password_hash tidak ikut terambil secara bawaan; gunakan User.unscoped() bila diperlukan (login/ubah sandi)
    defaultScope: { attributes: { exclude: ['passwordHash'] } },
  }
);

module.exports = User;
