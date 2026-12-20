const { Router } = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const sourceRoutes = require('./source.routes');
const categoryRoutes = require('./category.routes');
const transactionRoutes = require('./transaction.routes');

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/sources', sourceRoutes);
router.use('/categories', categoryRoutes);
router.use('/transactions', transactionRoutes);

// Route modul lain (transfers, budgets, reports, dashboard, savings-goals) ditambahkan pada hari berikutnya.

module.exports = router;
