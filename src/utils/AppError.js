/**
 * Error operasional yang aman ditampilkan ke klien.
 * Dipakai bersama errorHandler untuk menghasilkan respons JSON terstruktur.
 */
class AppError extends Error {
  /**
   * @param {number} status  Kode status HTTP
   * @param {string} message Pesan untuk pengguna (Bahasa Indonesia)
   * @param {string} code    Kode error mesin (mis. VALIDATION_ERROR)
   * @param {Array<{field: string, message: string}>} [errors] Detail error per kolom
   * @param {object} [details] Data tambahan (mis. saldo saat ini pada INSUFFICIENT_BALANCE)
   */
  constructor(status, message, code, errors, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.details = details;
    this.isOperational = true;
  }
}

module.exports = AppError;
