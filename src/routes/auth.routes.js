const { Router } = require('express');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const {
  registerSchema,
  loginSchema,
  changePasswordSchema,
} = require('../validators/auth.validator');

const router = Router();

// POST /api/v1/auth/register
router.post('/register', validate(registerSchema), asyncHandler(authController.register));

// POST /api/v1/auth/login
router.post('/login', validate(loginSchema), asyncHandler(authController.login));

// PUT /api/v1/auth/password (butuh token)
router.put(
  '/password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(authController.changePassword)
);

module.exports = router;
