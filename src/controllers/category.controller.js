const categoryService = require('../services/category.service');

const list = async (req, res) => {
  const data = await categoryService.list(req.user.id, req.validated?.query || {});
  return res.status(200).json({ success: true, message: 'Daftar kategori', data });
};

const create = async (req, res) => {
  const data = await categoryService.create(req.user.id, req.body);
  return res.status(201).json({ success: true, message: 'Kategori berhasil ditambahkan', data });
};

const update = async (req, res) => {
  const data = await categoryService.update(req.user.id, req.validated.params.id, req.body);
  return res.status(200).json({ success: true, message: 'Kategori berhasil diperbarui', data });
};

// moveToCategoryId dapat dikirim lewat query (?moveToCategoryId=) atau body JSON
const remove = async (req, res) => {
  const moveToCategoryId = req.validated?.query?.moveToCategoryId ?? req.body?.moveToCategoryId;
  const result = await categoryService.remove(req.user.id, req.validated.params.id, moveToCategoryId);
  const moved = result.movedTransactions > 0 || result.movedBudgets > 0;
  return res.status(200).json({
    success: true,
    message: moved
      ? 'Kategori berhasil dihapus dan data dipindahkan ke kategori tujuan'
      : 'Kategori berhasil dihapus',
    data: result,
  });
};

module.exports = { list, create, update, remove };
