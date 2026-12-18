const authService = require('../services/auth.service');

const register = async (req, res) => {
  const user = await authService.register(req.body);
  return res.status(201).json({
    success: true,
    message: 'Registrasi berhasil, silakan login',
    data: { user },
  });
};

const login = async (req, res) => {
  const data = await authService.login(req.body);
  return res.status(200).json({
    success: true,
    message: 'Login berhasil',
    data,
  });
};

const changePassword = async (req, res) => {
  await authService.changePassword(req.user.id, req.body);
  return res.status(200).json({
    success: true,
    message: 'Kata sandi berhasil diperbarui',
    data: null,
  });
};

module.exports = { register, login, changePassword };
