const dashboardService = require('../services/dashboard.service');

const get = async (req, res) => {
  const data = await dashboardService.getDashboard(req.user.id);
  return res.status(200).json({ success: true, message: 'Ringkasan dashboard', data });
};

module.exports = { get };
