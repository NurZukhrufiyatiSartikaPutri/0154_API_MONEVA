const { z } = require('zod');
const { moneyField, dateField, noteField } = require('./common');
const { isRealDate } = require('../utils/date');

const nameField = z
  .string({ error: 'Nama target tabungan wajib diisi' })
  .trim()
  .min(1, 'Nama target tabungan wajib diisi')
  .max(100, 'Nama target tabungan maksimal 100 karakter');

// Tanggal target opsional: '' atau null dianggap null (tanpa batas tanggal)
const optionalTargetDateField = z
  .string({ error: 'Tanggal target harus berupa teks' })
  .trim()
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? undefined : v || null))
  .refine((v) => v === undefined || v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && isRealDate(v)), {
    error: 'Tanggal target harus berformat YYYY-MM-DD dan valid',
  });

const goalContributionParamSchema = z.object({
  id: z.uuid({ error: 'ID target tidak valid' }),
  cid: z.uuid({ error: 'ID setoran tidak valid' }),
});

// REQ-SAV-1..2: nama & nominal target (> 0) wajib; tanggal target & initialAmount opsional
const createGoalSchema = z.object({
  name: nameField,
  targetAmount: moneyField('Nominal target'),
  targetDate: optionalTargetDateField,
  initialAmount: moneyField('Jumlah awal', { allowZero: true }).default(0),
});

const updateGoalSchema = z
  .object({
    name: nameField.optional(),
    targetAmount: moneyField('Nominal target').optional(),
    targetDate: optionalTargetDateField,
  })
  .refine((data) => Object.keys(data).some((k) => data[k] !== undefined), {
    error: 'Minimal satu data target tabungan harus diubah',
    path: ['name'],
  });

// REQ-SAV-3: setoran > 0; tanggal opsional (default hari ini di service)
const createContributionSchema = z.object({
  amount: moneyField('Nominal setoran'),
  contributionDate: dateField('Tanggal setoran').optional(),
  note: noteField,
});

const updateContributionSchema = z
  .object({
    amount: moneyField('Nominal setoran').optional(),
    contributionDate: dateField('Tanggal setoran').optional(),
    note: noteField,
  })
  .refine((data) => Object.keys(data).some((k) => data[k] !== undefined), {
    error: 'Minimal satu data setoran harus diubah',
    path: ['amount'],
  });

module.exports = {
  goalContributionParamSchema,
  createGoalSchema,
  updateGoalSchema,
  createContributionSchema,
  updateContributionSchema,
};
