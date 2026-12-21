const reportService = require('../services/report.service');

const summary = async (req, res) => {
  const data = await reportService.getSummary(req.user.id, req.validated.query);
  return res.status(200).json({ success: true, message: 'Ringkasan laporan keuangan', data });
};

const byCategory = async (req, res) => {
  const data = await reportService.getByCategory(req.user.id, req.validated.query);
  return res.status(200).json({ success: true, message: 'Laporan per kategori', data });
};

const trend = async (req, res) => {
  const data = await reportService.getTrend(req.user.id, req.validated.query);
  return res.status(200).json({ success: true, message: 'Laporan tren keuangan', data });
};

module.exports = { summary, byCategory, trend };
