const healthService = require('../services/health.service');

const check = (req, res) => {
  const data = healthService.getStatus();
  return res.status(200).json({
    success: true,
    message: 'MONEVA API berjalan dengan baik',
    data,
  });
};

module.exports = { check };
