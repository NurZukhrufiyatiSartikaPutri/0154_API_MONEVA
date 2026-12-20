const transactionService = require('../services/transaction.service');

const list = async (req, res) => {
  const { items, pagination } = await transactionService.list(req.user.id, req.validated.query);
  return res.status(200).json({
    success: true,
    message: 'Riwayat transaksi',
    data: items,
    pagination,
  });
};

// Respons POST/PUT/DELETE menyertakan budgetAlert (NEAR_LIMIT, EXCEEDED, atau null) - REQ-BDG-7
const create = async (req, res) => {
  const { data, budgetAlert } = await transactionService.create(req.user.id, req.body);
  return res.status(201).json({
    success: true,
    message: 'Transaksi berhasil dicatat',
    data,
    budgetAlert,
  });
};

const update = async (req, res) => {
  const { data, budgetAlert } = await transactionService.update(
    req.user.id,
    req.validated.params.id,
    req.body
  );
  return res.status(200).json({
    success: true,
    message: 'Transaksi berhasil diperbarui',
    data,
    budgetAlert,
  });
};

const remove = async (req, res) => {
  const { budgetAlert } = await transactionService.remove(req.user.id, req.validated.params.id);
  return res.status(200).json({
    success: true,
    message: 'Transaksi berhasil dihapus',
    data: null,
    budgetAlert,
  });
};

module.exports = { list, create, update, remove };
