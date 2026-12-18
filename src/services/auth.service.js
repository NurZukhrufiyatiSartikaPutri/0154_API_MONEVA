const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { UniqueConstraintError } = require('sequelize');
const env = require('../config/env');
const { sequelize, User } = require('../models');
const { seedDefaultCategories } = require('../database/defaultCategories');
const AppError = require('../utils/AppError');

// Hash palsu agar waktu respons login tetap sama walaupun email tidak terdaftar
const DUMMY_HASH = bcrypt.hashSync('moneva-dummy-password', env.bcryptSaltRounds);

const INVALID_CREDENTIALS = () =>
  new AppError(401, 'Email atau kata sandi salah', 'INVALID_CREDENTIALS');

const toPublicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const signToken = (userId) =>
  jwt.sign({}, env.jwt.secret, {
    subject: userId,
    expiresIn: env.jwt.expiresIn,
    algorithm: 'HS256',
  });

const emailTakenError = () =>
  new AppError(409, 'Email sudah terdaftar', 'EMAIL_ALREADY_EXISTS', [
    { field: 'email', message: 'Email sudah terdaftar' },
  ]);

// REQ-AUTH-1..3: registrasi + kategori bawaan dibuat dalam satu database transaction
const register = async ({ name, email, password }) => {
  const existing = await User.findOne({ where: { email } });
  if (existing) throw emailTakenError();

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds);

  try {
    const user = await sequelize.transaction(async (transaction) => {
      const created = await User.create({ name, email, passwordHash }, { transaction });
      await seedDefaultCategories(created.id, transaction);
      return created;
    });
    return toPublicUser(user);
  } catch (err) {
    // Menangani kondisi balapan: dua registrasi dengan email sama bersamaan
    if (err instanceof UniqueConstraintError) throw emailTakenError();
    throw err;
  }
};

// REQ-AUTH-4..5: pesan error sengaja umum agar tidak membocorkan bagian yang salah
const login = async ({ email, password }) => {
  const user = await User.unscoped().findOne({ where: { email } });

  const passwordMatches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !passwordMatches) throw INVALID_CREDENTIALS();

  return {
    token: signToken(user.id),
    tokenType: 'Bearer',
    expiresIn: env.jwt.expiresIn,
    user: toPublicUser(user),
  };
};

// REQ-AUTH-9: ubah kata sandi
const changePassword = async (userId, { oldPassword, newPassword }) => {
  const user = await User.unscoped().findByPk(userId);
  if (!user) throw new AppError(401, 'Sesi tidak valid, silakan login kembali', 'UNAUTHORIZED');

  const matches = await bcrypt.compare(oldPassword, user.passwordHash);
  if (!matches) {
    throw new AppError(400, 'Kata sandi lama salah', 'INVALID_OLD_PASSWORD', [
      { field: 'oldPassword', message: 'Kata sandi lama salah' },
    ]);
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.bcryptSaltRounds);
  await user.save();
};

module.exports = { register, login, changePassword };
