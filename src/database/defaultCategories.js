const { Category } = require('../models');

/**
 * Kategori bawaan yang dibuat otomatis saat registrasi (REQ-CAT-1).
 * Daftar ini usulan awal (SRS: "daftar kategori: TBD") dan dapat diubah pengguna.
 * "Biaya Admin" dibutuhkan untuk mencatat biaya admin transfer (REQ-TRF-8).
 */
const DEFAULT_CATEGORIES = [
  { type: 'INCOME', name: 'Gaji' },
  { type: 'INCOME', name: 'Bonus' },
  { type: 'INCOME', name: 'Hadiah' },
  { type: 'INCOME', name: 'Investasi' },
  { type: 'INCOME', name: 'Lainnya' },
  { type: 'EXPENSE', name: 'Makanan & Minuman' },
  { type: 'EXPENSE', name: 'Transportasi' },
  { type: 'EXPENSE', name: 'Belanja' },
  { type: 'EXPENSE', name: 'Tagihan & Utilitas' },
  { type: 'EXPENSE', name: 'Hiburan' },
  { type: 'EXPENSE', name: 'Kesehatan' },
  { type: 'EXPENSE', name: 'Pendidikan' },
  { type: 'EXPENSE', name: 'Biaya Admin' },
  { type: 'EXPENSE', name: 'Lainnya' },
];

const seedDefaultCategories = (userId, transaction) =>
  Category.bulkCreate(
    DEFAULT_CATEGORIES.map((c) => ({ ...c, userId, isDefault: true })),
    { transaction }
  );

module.exports = { DEFAULT_CATEGORIES, seedDefaultCategories };
