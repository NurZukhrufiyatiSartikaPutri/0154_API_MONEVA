const sourceService = require('../services/source.service');

const list = async (req, res) => {
  const includeInactive = req.validated?.query?.includeInactive === 'true';
  const data = await sourceService.list(req.user.id, { includeInactive });
  return res.status(200).json({ success: true, message: 'Daftar sumber uang', data });
};

const create = async (req, res) => {
  const data = await sourceService.create(req.user.id, req.body);
  return res.status(201).json({ success: true, message: 'Sumber uang berhasil ditambahkan', data });
};

const update = async (req, res) => {
  const data = await sourceService.update(req.user.id, req.validated.params.id, req.body);
  return res.status(200).json({ success: true, message: 'Sumber uang berhasil diperbarui', data });
};

const remove = async (req, res) => {
  const { action, message } = await sourceService.remove(req.user.id, req.validated.params.id);
  return res.status(200).json({ success: true, message, data: { action } });
};

module.exports = { list, create, update, remove };
