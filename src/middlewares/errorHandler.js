const { UniqueConstraintError, ForeignKeyConstraintError, ValidationError } = require('sequelize');

// Handler untuk route yang tidak ditemukan (404)
const notFoundHandler = (req, res) => {
  return res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
    code: 'NOT_FOUND',
  });
};

// Menerjemahkan error Sequelize/body-parser menjadi {status, message, code}
const normalizeError = (err) => {
  if (err.type === 'entity.parse.failed') {
    return { status: 400, message: 'Format JSON tidak valid', code: 'INVALID_JSON' };
  }
  if (err instanceof UniqueConstraintError) {
    return { status: 409, message: 'Data sudah ada (duplikat)', code: 'CONFLICT' };
  }
  if (err instanceof ForeignKeyConstraintError) {
    return {
      status: 409,
      message: 'Data masih terhubung dengan data lain atau referensi tidak valid',
      code: 'CONFLICT',
    };
  }
  if (err instanceof ValidationError) {
    return {
      status: 400,
      message: 'Data yang dikirim tidak valid',
      code: 'VALIDATION_ERROR',
      errors: err.errors.map((e) => ({ field: e.path, message: e.message })),
    };
  }
  return null;
};

// Handler error terpusat dengan format respons terstruktur
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const normalized = normalizeError(err);
  const status = normalized?.status || err.status || err.statusCode || 500;
  const isServerError = status >= 500;

  if (isServerError) {
    console.error('[ERROR]', err);
  }

  const body = {
    success: false,
    message: isServerError
      ? 'Terjadi kesalahan pada server'
      : normalized?.message || err.message,
    code: isServerError
      ? 'INTERNAL_SERVER_ERROR'
      : normalized?.code || (typeof err.code === 'string' ? err.code : 'ERROR'),
  };

  const errors = normalized?.errors || err.errors;
  if (!isServerError && Array.isArray(errors) && errors.length > 0) {
    body.errors = errors;
  }
  if (!isServerError && err.details) {
    body.details = err.details;
  }

  return res.status(status).json(body);
};

module.exports = { notFoundHandler, errorHandler };
