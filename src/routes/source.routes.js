const { Router } = require('express');
const controller = require('../controllers/source.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const { idParamSchema } = require('../validators/common');
const {
  createSourceSchema,
  updateSourceSchema,
  listSourcesQuerySchema,
} = require('../validators/source.validator');

const router = Router();
router.use(authenticate);

// GET /api/v1/sources?includeInactive=
router.get('/', validate(listSourcesQuerySchema, 'query'), asyncHandler(controller.list));
// POST /api/v1/sources
router.post('/', validate(createSourceSchema), asyncHandler(controller.create));
// PUT /api/v1/sources/:id
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateSourceSchema),
  asyncHandler(controller.update)
);
// DELETE /api/v1/sources/:id (hapus permanen atau arsipkan)
router.delete('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.remove));

module.exports = router;
