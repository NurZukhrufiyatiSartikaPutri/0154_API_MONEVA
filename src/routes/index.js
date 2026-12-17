const { Router } = require('express');
const healthRoutes = require('./health.routes');

const router = Router();

router.use('/health', healthRoutes);

// Route modul lain (auth, sources, categories, dst.) ditambahkan pada hari berikutnya.

module.exports = router;
