const { Router } = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const sourceRoutes = require('./source.routes');
const categoryRoutes = require('./category.routes');
const transactionRoutes = require('./transaction.routes');
const transferRoutes = require('./transfer.routes');
const budgetRoutes = require('./budget.routes');
const reportRoutes = require('./report.routes');
const dashboardRoutes = require('./dashboard.routes');
const savingsRoutes = require('./savings.routes');

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/sources', sourceRoutes);
router.use('/categories', categoryRoutes);
router.use('/transactions', transactionRoutes);
router.use('/transfers', transferRoutes);
router.use('/budgets', budgetRoutes);
router.use('/reports', reportRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/savings-goals', savingsRoutes);

module.exports = router;
