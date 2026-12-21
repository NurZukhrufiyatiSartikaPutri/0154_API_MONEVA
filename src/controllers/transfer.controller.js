const transferService = require('../services/transfer.service');

const list = async (req, res) => {
  const { items, pagination } = await transferService.list(req.user.id, req.validated.query);
  return res.status(200).json({
    success: true,
    message: 'Riwayat transfer',
    data: items,
    pagination,
  });
};

const create = async (req, res) => {
  const data = await transferService.create(req.user.id, req.body);
  return res.status(201).json({
    success: true,
    message: 'Transfer berhasil dicatat',
    data,
  });
};

const update = async (req, res) => {
  const data = await transferService.update(req.user.id, req.validated.params.id, req.body);
  return res.status(200).json({
    success: true,
    message: 'Transfer berhasil diperbarui',
    data,
  });
};

const remove = async (req, res) => {
  await transferService.remove(req.user.id, req.validated.params.id);
  return res.status(200).json({
    success: true,
    message: 'Transfer berhasil dihapus',
    data: null,
  });
};

module.exports = { list, create, update, remove };
