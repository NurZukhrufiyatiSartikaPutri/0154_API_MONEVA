const AppError = require('../utils/AppError');

const collectErrors = (issues) => {
  const seen = new Set();
  const errors = [];
  for (const issue of issues) {
    const field = issue.path.join('.') || 'body';
    if (seen.has(field)) continue; // satu pesan per kolom
    seen.add(field);
    errors.push({ field, message: issue.message });
  }
  return errors;
};

/**
 * Middleware validasi memakai skema Zod.
 * - source 'body'   : hasil parse menggantikan req.body
 * - source 'query'  : hasil parse disimpan di req.validated.query (req.query read-only di Express 5);
 *                     parameter kosong (?type=) dianggap tidak dikirim
 * - source 'params' : hasil parse disimpan di req.validated.params; ID tidak valid -> 404
 * Respons gagal: 400 dengan daftar error per kolom agar aplikasi mobile dapat
 * menampilkannya di dekat kolom terkait.
 */
const validate = (schema, source = 'body') => (req, res, next) => {
  let input = source === 'body' ? req.body ?? {} : req[source] ?? {};

  if (source === 'query') {
    input = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== ''));
  }

  const result = schema.safeParse(input);

  if (!result.success) {
    if (source === 'params') {
      return next(new AppError(404, 'Data tidak ditemukan', 'NOT_FOUND'));
    }
    return next(
      new AppError(400, 'Data yang dikirim tidak valid', 'VALIDATION_ERROR', collectErrors(result.error.issues))
    );
  }

  if (source === 'body') {
    req.body = result.data;
  } else {
    req.validated = { ...(req.validated || {}), [source]: result.data };
  }
  return next();
};

module.exports = validate;
