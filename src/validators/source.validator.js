const { z } = require('zod');
const { moneyField } = require('./common');

const sourceType = z.enum(['BANK', 'EWALLET', 'CASH'], {
  error: 'Jenis sumber uang harus BANK, EWALLET, atau CASH',
});

const nameField = z
  .string({ error: 'Nama sumber uang wajib diisi' })
  .trim()
  .min(1, 'Nama sumber uang wajib diisi')
  .max(100, 'Nama sumber uang maksimal 100 karakter');

// REQ-SRC-3: nama, jenis, dan saldo awal (boleh 0)
const createSourceSchema = z.object({
  name: nameField,
  type: sourceType,
  initialBalance: moneyField('Saldo awal', { allowZero: true }).default(0),
});

// REQ-SRC-8: ubah nama/jenis (saldo awal boleh dikoreksi, saldo dihitung ulang otomatis)
const updateSourceSchema = z
  .object({
    name: nameField.optional(),
    type: sourceType.optional(),
    initialBalance: moneyField('Saldo awal', { allowZero: true }).optional(),
    isActive: z.boolean({ error: 'isActive harus true atau false' }).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Minimal satu data harus diubah',
    path: ['name'],
  });

const listSourcesQuerySchema = z.object({
  includeInactive: z.enum(['true', 'false'], { error: 'includeInactive harus true atau false' }).optional(),
});

module.exports = { createSourceSchema, updateSourceSchema, listSourcesQuerySchema };
