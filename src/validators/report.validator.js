const { z } = require('zod');
const { dateField, uuidField } = require('./common');

const baseReportShape = {
  from: dateField('Tanggal awal').optional(),
  to: dateField('Tanggal akhir').optional(),
  sourceId: uuidField('Sumber uang tidak valid').optional(),
};

const dateRangeRefine = (schema) =>
  schema.refine((q) => !q.from || !q.to || q.from <= q.to, {
    error: 'Tanggal awal tidak boleh setelah tanggal akhir',
    path: ['from'],
  });

const summaryQuerySchema = dateRangeRefine(z.object(baseReportShape));

const byCategoryQuerySchema = dateRangeRefine(
  z.object({
    ...baseReportShape,
    type: z
      .enum(['INCOME', 'EXPENSE'], { error: 'Tipe harus INCOME atau EXPENSE' })
      .default('EXPENSE'),
  })
);

const trendQuerySchema = dateRangeRefine(
  z.object({
    ...baseReportShape,
    groupBy: z
      .enum(['day', 'week', 'month'], { error: 'groupBy harus day, week, atau month' })
      .default('day'),
  })
);

module.exports = { summaryQuerySchema, byCategoryQuerySchema, trendQuerySchema };
