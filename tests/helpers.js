/**
 * Helper bersama untuk uji integrasi API (memakai PostgreSQL lokal).
 * Setiap uji membuat pengguna dengan email unik @moneva.test dan membersihkannya di akhir.
 */
const app = require('../app');
const {
  sequelize,
  User,
  MoneySource,
  Category,
  Transaction,
  Transfer,
  Budget,
  SavingsGoal,
  SavingsContribution,
} = require('../src/models');

let server;
let baseUrl;
const emails = [];
const stamp = Date.now();

const startServer = () =>
  new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
      resolve();
    });
  });

const call = async (method, path, body, token) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

// Registrasi + login, mengembalikan { token, userId, email }
const createUser = async (label) => {
  const email = `uji_${label}_${stamp}@moneva.test`.toLowerCase();
  emails.push(email);
  await call('POST', '/auth/register', { name: `Uji ${label}`, email, password: 'rahasia123' });
  const { body } = await call('POST', '/auth/login', { email, password: 'rahasia123' });
  return { token: body.data.token, userId: body.data.user.id, email };
};

const createSource = async (token, name, initialBalance = 0, type = 'BANK') => {
  const { body } = await call('POST', '/sources', { name, type, initialBalance }, token);
  return body.data;
};

const findCategory = async (userId, name, type) =>
  Category.findOne({ where: { userId, name, type } });

// Hapus seluruh data pengguna uji sesuai urutan FK (anak dulu)
const cleanup = async () => {
  const users = await User.findAll({ where: { email: emails } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await SavingsContribution.destroy({ where: { userId: ids } });
    await SavingsGoal.destroy({ where: { userId: ids } });
    await Transaction.destroy({ where: { userId: ids } });
    await Transfer.destroy({ where: { userId: ids } });
    await Budget.destroy({ where: { userId: ids } });
    await MoneySource.destroy({ where: { userId: ids } });
    await Category.destroy({ where: { userId: ids } });
    await User.destroy({ where: { id: ids } });
  }
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
};

module.exports = { startServer, call, createUser, createSource, findCategory, cleanup };
