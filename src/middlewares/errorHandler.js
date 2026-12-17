// Handler untuk route yang tidak ditemukan (404)
const notFoundHandler = (req, res) => {
  return res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
    code: 'NOT_FOUND',
  });
};

// Handler error terpusat dengan format respons terstruktur
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // JSON body tidak valid
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Format JSON tidak valid',
      code: 'INVALID_JSON',
    });
  }

  const status = err.status || err.statusCode || 500;
  const isServerError = status >= 500;

  if (isServerError) {
    console.error('[ERROR]', err);
  }

  return res.status(status).json({
    success: false,
    message: isServerError ? 'Terjadi kesalahan pada server' : err.message,
    code: err.code || (isServerError ? 'INTERNAL_SERVER_ERROR' : 'ERROR'),
  });
};

module.exports = { notFoundHandler, errorHandler };
