const { Router } = require('express');
const controller = require('../controllers/category.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const { idParamSchema } = require('../validators/common');
const {
  createCategorySchema,
  updateCategorySchema,
  listCategoriesQuerySchema,
  deleteCategoryQuerySchema,
} = require('../validators/category.validator');

const router = Router();
router.use(authenticate);

// GET /api/v1/categories?type=INCOME|EXPENSE
router.get('/', validate(listCategoriesQuerySchema, 'query'), asyncHandler(controller.list));
// POST /api/v1/categories
router.post('/', validate(createCategorySchema), asyncHandler(controller.create));
// PUT /api/v1/categories/:id
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateCategorySchema),
  asyncHandler(controller.update)
);
// DELETE /api/v1/categories/:id?moveToCategoryId=
router.delete(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(deleteCategoryQuerySchema, 'query'),
  asyncHandler(controller.remove)
);

module.exports = router;
