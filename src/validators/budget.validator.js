const { z } = require('zod');
const { moneyField, uuidField } = require('./common');
const { isValidMonth, firstOfMonth } = require('../utils/date');

// Menerima 'YYYY-MM' atau 'YYYY-MM-01' dan menormalisasi ke tanggal 1 ('YYYY-MM-01')
const periodMonthField = z
  .string({ error: 'Periode bulan wajib diisi' })
  .trim()
  .refine(
    (v) =>
      (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) || /^\d{4}-(0[1-9]|1[0-2])-01$/.test(v)),
    { error: 'Periode bulan harus berformat YYYY-MM (atau YYYY-MM-01)' }
  )
  .transform((v) => firstOfMonth(v));

const alertThresholdField = z
  .number({ error: 'Ambang peringatan harus berupa angka' })
  .int('Ambang peringatan harus bilangan bulat')
  .min(1, 'Ambang peringatan minimal 1%')
  .max(100, 'Ambang peringatan maksimal 100%');

const listBudgetsQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .refine(isValidMonth, { error: 'Parameter month harus berformat YYYY-MM' })
    .optional(),
});

// REQ-BDG-1..2: satu anggaran per kategori pengeluaran per bulan
const createBudgetSchema = z.object({
  categoryId: uuidField('Kategori wajib dipilih'),
  limitAmount: moneyField('Batas anggaran'),
  periodMonth: periodMonthField,
  alertThreshold: alertThresholdField.default(80),
});

// REQ-BDG-8: ubah batas nominal atau ambang peringatan
const updateBudgetSchema = z
  .object({
    limitAmount: moneyField('Batas anggaran').optional(),
    alertThreshold: alertThresholdField.optional(),
  })
  .refine((data) => Object.keys(data).some((k) => data[k] !== undefined), {
    error: 'Minimal satu data anggaran harus diubah',
    path: ['limitAmount'],
  });

module.exports = { listBudgetsQuerySchema, createBudgetSchema, updateBudgetSchema };
