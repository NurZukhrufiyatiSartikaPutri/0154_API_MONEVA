const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Memverifikasi header "Authorization: Bearer <token>" lalu mengisi req.user.
 * Seluruh query data harus memakai req.user.id agar data terisolasi per pengguna (REQ-AUTH-8).
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'Token autentikasi tidak ditemukan', 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwt.secret, { algorithms: ['HS256'] });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError(401, 'Sesi telah berakhir, silakan login kembali', 'TOKEN_EXPIRED');
    }
    throw new AppError(401, 'Token autentikasi tidak valid', 'INVALID_TOKEN');
  }

  const user = await User.findByPk(payload.sub);
  if (!user) {
    throw new AppError(401, 'Akun tidak ditemukan, silakan login kembali', 'UNAUTHORIZED');
  }

  req.user = { id: user.id, name: user.name, email: user.email };
  return next();
});

module.exports = { authenticate };
