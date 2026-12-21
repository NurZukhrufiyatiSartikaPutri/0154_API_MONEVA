const { z } = require('zod');
const { moneyField, dateField, uuidField, noteField } = require('./common');

// REQ-TRF-1..3: asal != tujuan, nominal > 0, biaya admin >= 0
const createTransferSchema = z
  .object({
    fromSourceId: uuidField('Sumber uang asal wajib dipilih'),
    toSourceId: uuidField('Sumber uang tujuan wajib dipilih'),
    amount: moneyField('Nominal transfer'),
    adminFee: moneyField('Biaya admin', { allowZero: true }).default(0),
    transferDate: dateField('Tanggal transfer'),
    note: noteField,
    confirmOverdraft: z.boolean({ error: 'confirmOverdraft harus true atau false' }).optional(),
  })
  .refine((data) => data.fromSourceId !== data.toSourceId, {
    error: 'Sumber uang asal dan tujuan harus berbeda',
    path: ['toSourceId'],
  });

const updateTransferSchema = z
  .object({
    fromSourceId: uuidField('Sumber uang asal tidak valid').optional(),
    toSourceId: uuidField('Sumber uang tujuan tidak valid').optional(),
    amount: moneyField('Nominal transfer').optional(),
    adminFee: moneyField('Biaya admin', { allowZero: true }).optional(),
    transferDate: dateField('Tanggal transfer').optional(),
    note: noteField,
    confirmOverdraft: z.boolean({ error: 'confirmOverdraft harus true atau false' }).optional(),
  })
  .refine(
    (data) => Object.keys(data).some((k) => k !== 'confirmOverdraft' && data[k] !== undefined),
    { error: 'Minimal satu data transfer harus diubah', path: ['amount'] }
  )
  .refine(
    (data) =>
      !data.fromSourceId || !data.toSourceId || data.fromSourceId !== data.toSourceId,
    { error: 'Sumber uang asal dan tujuan harus berbeda', path: ['toSourceId'] }
  );

const listTransfersQuerySchema = z
  .object({
    from: dateField('Tanggal awal').optional(),
    to: dateField('Tanggal akhir').optional(),
    sourceId: uuidField('Sumber uang tidak valid').optional(),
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

module.exports = { createTransferSchema, updateTransferSchema, listTransfersQuerySchema };
