// Utilitas nominal uang. Kolom NUMERIC dari PostgreSQL dibaca sebagai string,
// perbandingan dilakukan dalam satuan sen (integer) agar tidak ada selisih pembulatan.

const toNumber = (value) => {
  const n = Number(value);
  return value === null || value === undefined || !Number.isFinite(n) ? 0 : n;
};

const toCents = (value) => Math.round(Number(value) * 100);

const fromCents = (cents) => cents / 100;

module.exports = { toNumber, toCents, fromCents };
