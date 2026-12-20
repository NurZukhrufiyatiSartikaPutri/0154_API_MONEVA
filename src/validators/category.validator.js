const { z } = require('zod');

const categoryType = z.enum(['INCOME', 'EXPENSE'], {
  error: 'Tipe kategori harus INCOME atau EXPENSE',
});

const nameField = z
  .string({ error: 'Nama kategori wajib diisi' })
  .trim()
  .min(1, 'Nama kategori wajib diisi')
  .max(100, 'Nama kategori maksimal 100 karakter');

const createCategorySchema = z.object({
  name: nameField,
  type: categoryType,
});

// Tipe kategori tidak dapat diubah agar transaksi yang sudah ada tetap konsisten
const updateCategorySchema = z.object({
  name: nameField,
});

const listCategoriesQuerySchema = z.object({
  type: categoryType.optional(),
});

const deleteCategoryQuerySchema = z.object({
  moveToCategoryId: z.uuid({ error: 'Kategori tujuan tidak valid' }).optional(),
});

module.exports = {
  createCategorySchema,
  updateCategorySchema,
  listCategoriesQuerySchema,
  deleteCategoryQuerySchema,
};
