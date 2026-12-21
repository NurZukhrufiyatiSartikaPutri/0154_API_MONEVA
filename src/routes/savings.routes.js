const { Router } = require('express');
const controller = require('../controllers/savings.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const { idParamSchema } = require('../validators/common');
const {
  goalContributionParamSchema,
  createGoalSchema,
  updateGoalSchema,
  createContributionSchema,
  updateContributionSchema,
} = require('../validators/savings.validator');

const router = Router();
router.use(authenticate);

// GET /api/v1/savings-goals
router.get('/', asyncHandler(controller.list));
// POST /api/v1/savings-goals
router.post('/', validate(createGoalSchema), asyncHandler(controller.create));
// GET /api/v1/savings-goals/:id
router.get('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.getById));
// PUT /api/v1/savings-goals/:id
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateGoalSchema),
  asyncHandler(controller.update)
);
// DELETE /api/v1/savings-goals/:id
router.delete('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.remove));

// POST /api/v1/savings-goals/:id/contributions
router.post(
  '/:id/contributions',
  validate(idParamSchema, 'params'),
  validate(createContributionSchema),
  asyncHandler(controller.addContribution)
);
// PUT /api/v1/savings-goals/:id/contributions/:cid
router.put(
  '/:id/contributions/:cid',
  validate(goalContributionParamSchema, 'params'),
  validate(updateContributionSchema),
  asyncHandler(controller.updateContribution)
);
// DELETE /api/v1/savings-goals/:id/contributions/:cid
router.delete(
  '/:id/contributions/:cid',
  validate(goalContributionParamSchema, 'params'),
  asyncHandler(controller.removeContribution)
);

module.exports = router;
