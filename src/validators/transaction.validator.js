const { z } = require('zod');
const { moneyField, dateField, uuidField, noteField } = require('./common');

const trxType = z.enum(['INCOME', 'EXPENSE'], {
  error: 'Tipe transaksi harus INCOME atau EXPENSE',
});

// REQ-TRX-2: nominal (> 0), sumber uang, kategori, tanggal wajib; catatan opsional
const createTransactionSchema = z.object({
  type: trxType,
  amount: moneyField('Nominal'),
  sourceId: uuidField('Sumber uang wajib dipilih'),
  categoryId: uuidField('Kategori wajib dipilih'),
  trxDate: dateField('Tanggal'),
  note: noteField,
  confirmOverdraft: z.boolean({ error: 'confirmOverdraft harus true atau false' }).optional(),
});

const updateTransactionSchema = z
  .object({
    type: trxType.optional(),
    amount: moneyField('Nominal').optional(),
    sourceId: uuidField('Sumber uang tidak valid').optional(),
    categoryId: uuidField('Kategori tidak valid').optional(),
    trxDate: dateField('Tanggal').optional(),
    note: noteField,
    confirmOverdraft: z.boolean({ error: 'confirmOverdraft harus true atau false' }).optional(),
  })
  .refine(
    (data) => Object.keys(data).some((k) => k !== 'confirmOverdraft' && data[k] !== undefined),
    { error: 'Minimal satu data transaksi harus diubah', path: ['amount'] }
  );

// REQ-TRX-6, 7, 10 + NFR-PERF-3 (paginasi)
const listTransactionsQuerySchema = z
  .object({
    from: dateField('Tanggal awal').optional(),
    to: dateField('Tanggal akhir').optional(),
    sourceId: uuidField('Sumber uang tidak valid').optional(),
    categoryId: uuidField('Kategori tidak valid').optional(),
    type: trxType.optional(),
    search: z.string().trim().max(100, 'Kata kunci maksimal 100 karakter').optional(),
    page: z.coerce
      .number({ error: 'Halaman harus berupa angka' })
      .int('Halaman harus bilangan bulat')
      .min(1, 'Halaman minimal 1')
      .default(1),
    limit: z.coerce
      .number({ error: 'Limit harus berupa angka' })
      .int('Limit harus bilangan bulat')
      .min(1, 'Limit minimal 1')
      .max(100, 'Limit maksimal 100')
      .default(20),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    error: 'Tanggal awal tidak boleh setelah tanggal akhir',
    path: ['from'],
  });

module.exports = { createTransactionSchema, updateTransactionSchema, listTransactionsQuerySchema };
