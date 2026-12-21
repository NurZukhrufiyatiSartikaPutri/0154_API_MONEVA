const { Router } = require('express');
const controller = require('../controllers/budget.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const { idParamSchema } = require('../validators/common');
const {
  listBudgetsQuerySchema,
  createBudgetSchema,
  updateBudgetSchema,
} = require('../validators/budget.validator');

const router = Router();
router.use(authenticate);

// GET /api/v1/budgets?month=YYYY-MM
router.get('/', validate(listBudgetsQuerySchema, 'query'), asyncHandler(controller.list));
// POST /api/v1/budgets
router.post('/', validate(createBudgetSchema), asyncHandler(controller.create));
// PUT /api/v1/budgets/:id
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateBudgetSchema),
  asyncHandler(controller.update)
);
// DELETE /api/v1/budgets/:id
router.delete('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.remove));

module.exports = router;
