const { Router } = require('express');
const healthController = require('../controllers/health.controller');

const router = Router();

// GET /api/v1/health
router.get('/', healthController.check);

module.exports = router;
