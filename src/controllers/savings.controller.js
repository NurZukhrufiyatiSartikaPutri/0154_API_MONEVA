const savingsService = require('../services/savings.service');

const list = async (req, res) => {
  const data = await savingsService.list(req.user.id);
  return res.status(200).json({ success: true, message: 'Daftar target tabungan', data });
};

const getById = async (req, res) => {
  const data = await savingsService.getById(req.user.id, req.validated.params.id);
  return res.status(200).json({ success: true, message: 'Detail target tabungan', data });
};

const create = async (req, res) => {
  const data = await savingsService.create(req.user.id, req.body);
  return res.status(201).json({ success: true, message: 'Target tabungan berhasil dibuat', data });
};

const update = async (req, res) => {
  const data = await savingsService.update(req.user.id, req.validated.params.id, req.body);
  return res.status(200).json({ success: true, message: 'Target tabungan berhasil diperbarui', data });
};

const remove = async (req, res) => {
  await savingsService.remove(req.user.id, req.validated.params.id);
  return res.status(200).json({ success: true, message: 'Target tabungan berhasil dihapus', data: null });
};

const addContribution = async (req, res) => {
  const data = await savingsService.addContribution(req.user.id, req.validated.params.id, req.body);
  return res.status(201).json({ success: true, message: 'Setoran tabungan berhasil ditambahkan', data });
};

const updateContribution = async (req, res) => {
  const { id, cid } = req.validated.params;
  const data = await savingsService.updateContribution(req.user.id, id, cid, req.body);
  return res.status(200).json({ success: true, message: 'Setoran tabungan berhasil diperbarui', data });
};

const removeContribution = async (req, res) => {
  const { id, cid } = req.validated.params;
  const data = await savingsService.removeContribution(req.user.id, id, cid);
  return res.status(200).json({ success: true, message: 'Setoran tabungan berhasil dihapus', data });
};

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
  addContribution,
  updateContribution,
  removeContribution,
};
