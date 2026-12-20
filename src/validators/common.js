const { z } = require('zod');
const { isRealDate } = require('../utils/date');

const MAX_MONEY = 9999999999999.99; // batas NUMERIC(15,2)

const hasMaxTwoDecimals = (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;

/**
 * Nominal uang: wajib angka (bukan string), maksimal 2 desimal.
 * allowZero=false -> harus > 0 (transaksi, transfer, anggaran, tabungan)
 * allowZero=true  -> boleh 0 (saldo awal, biaya admin)
 */
const moneyField = (label, { allowZero = false } = {}) =>
  z
    .number({ error: `${label} harus berupa angka` })
    .refine((v) => (allowZero ? v >= 0 : v > 0), {
      error: allowZero ? `${label} tidak boleh negatif` : `${label} harus lebih dari 0`,
    })
    .refine(hasMaxTwoDecimals, { error: `${label} maksimal 2 angka di belakang koma` })
    .refine((v) => v <= MAX_MONEY, { error: `${label} terlalu besar` });

// Tanggal format YYYY-MM-DD dan harus tanggal kalender yang nyata
const dateField = (label) =>
  z
    .string({ error: `${label} wajib diisi` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} harus berformat YYYY-MM-DD`)
    .refine(isRealDate, { error: `${label} tidak valid` });

const uuidField = (message) => z.uuid({ error: message });

// Catatan opsional: string kosong dianggap null (menghapus catatan); undefined = tidak diubah
const noteField = z
  .string({ error: 'Catatan harus berupa teks' })
  .trim()
  .max(255, 'Catatan maksimal 255 karakter')
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? undefined : v || null));

const idParamSchema = z.object({
  id: z.uuid({ error: 'ID tidak valid' }),
});

module.exports = { moneyField, dateField, uuidField, noteField, idParamSchema, MAX_MONEY };
