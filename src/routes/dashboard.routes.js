const { Router } = require('express');
const controller = require('../controllers/dashboard.controller');
const { authenticate } = require('../middlewares/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();
router.use(authenticate);

// GET /api/v1/dashboard
router.get('/', asyncHandler(controller.get));

module.exports = router;
