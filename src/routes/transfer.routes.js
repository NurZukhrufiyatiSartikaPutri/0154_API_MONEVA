const { Router } = require('express');
const controller = require('../controllers/transfer.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const { idParamSchema } = require('../validators/common');
const {
  createTransferSchema,
  updateTransferSchema,
  listTransfersQuerySchema,
} = require('../validators/transfer.validator');

const router = Router();
router.use(authenticate);

// GET /api/v1/transfers?from=&to=&sourceId=&page=&limit=
router.get('/', validate(listTransfersQuerySchema, 'query'), asyncHandler(controller.list));
// POST /api/v1/transfers
router.post('/', validate(createTransferSchema), asyncHandler(controller.create));
// PUT /api/v1/transfers/:id
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateTransferSchema),
  asyncHandler(controller.update)
);
// DELETE /api/v1/transfers/:id
router.delete('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.remove));

module.exports = router;
