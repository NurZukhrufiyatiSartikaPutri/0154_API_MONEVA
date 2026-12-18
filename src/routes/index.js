const { Router } = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);

// Route modul lain (sources, categories, transactions, dst.) ditambahkan pada hari berikutnya.

module.exports = router;
