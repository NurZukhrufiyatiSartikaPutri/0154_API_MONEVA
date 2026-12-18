const AppError = require('../utils/AppError');

/**
 * Middleware validasi body memakai skema Zod.
 * Respons gagal: 400 dengan daftar error per kolom (satu pesan per kolom)
 * agar aplikasi mobile dapat menampilkannya di dekat kolom terkait.
 */
const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});

  if (!result.success) {
    const seen = new Set();
    const errors = [];
    for (const issue of result.error.issues) {
      const field = issue.path.join('.') || 'body';
      if (seen.has(field)) continue;
      seen.add(field);
      errors.push({ field, message: issue.message });
    }
    return next(new AppError(400, 'Data yang dikirim tidak valid', 'VALIDATION_ERROR', errors));
  }

  req.body = result.data;
  return next();
};

module.exports = validate;
