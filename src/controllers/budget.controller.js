const budgetService = require('../services/budget.service');

const list = async (req, res) => {
  const data = await budgetService.list(req.user.id, req.validated?.query || {});
  return res.status(200).json({ success: true, message: 'Daftar anggaran', data });
};

const create = async (req, res) => {
  const data = await budgetService.create(req.user.id, req.body);
  return res.status(201).json({ success: true, message: 'Anggaran berhasil dibuat', data });
};

const update = async (req, res) => {
  const data = await budgetService.update(req.user.id, req.validated.params.id, req.body);
  return res.status(200).json({ success: true, message: 'Anggaran berhasil diperbarui', data });
};

const remove = async (req, res) => {
  await budgetService.remove(req.user.id, req.validated.params.id);
  return res.status(200).json({ success: true, message: 'Anggaran berhasil dihapus', data: null });
};

module.exports = { list, create, update, remove };
