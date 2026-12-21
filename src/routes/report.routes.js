const { Router } = require('express');
const controller = require('../controllers/report.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const {
  summaryQuerySchema,
  byCategoryQuerySchema,
  trendQuerySchema,
} = require('../validators/report.validator');

const router = Router();
router.use(authenticate);

// GET /api/v1/reports/summary?from=&to=&sourceId=
router.get('/summary', validate(summaryQuerySchema, 'query'), asyncHandler(controller.summary));
// GET /api/v1/reports/by-category?from=&to=&sourceId=&type=
router.get(
  '/by-category',
  validate(byCategoryQuerySchema, 'query'),
  asyncHandler(controller.byCategory)
);
// GET /api/v1/reports/trend?from=&to=&sourceId=&groupBy=day|week|month
router.get('/trend', validate(trendQuerySchema, 'query'), asyncHandler(controller.trend));

module.exports = router;
