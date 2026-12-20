const { Router } = require('express');
const controller = require('../controllers/transaction.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const { idParamSchema } = require('../validators/common');
const {
  createTransactionSchema,
  updateTransactionSchema,
  listTransactionsQuerySchema,
} = require('../validators/transaction.validator');

const router = Router();
router.use(authenticate);

// GET /api/v1/transactions?from=&to=&sourceId=&categoryId=&type=&search=&page=&limit=
router.get('/', validate(listTransactionsQuerySchema, 'query'), asyncHandler(controller.list));
// POST /api/v1/transactions
router.post('/', validate(createTransactionSchema), asyncHandler(controller.create));
// PUT /api/v1/transactions/:id
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateTransactionSchema),
  asyncHandler(controller.update)
);
// DELETE /api/v1/transactions/:id
router.delete('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.remove));

module.exports = router;
