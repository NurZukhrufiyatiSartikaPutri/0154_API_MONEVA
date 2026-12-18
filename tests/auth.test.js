const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const app = require('../app');
const env = require('../src/config/env');
const { sequelize, User, Category } = require('../src/models');
const { DEFAULT_CATEGORIES } = require('../src/database/defaultCategories');

let server;
let baseUrl;
const createdEmails = [];
const stamp = Date.now();
const newEmail = (label) => {
  const email = `uji_${label}_${stamp}@moneva.test`;
  createdEmails.push(email);
  return email;
};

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

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
      resolve();
    });
  });
});

test.after(async () => {
  // Bersihkan data uji (kategori dulu karena FK ON DELETE RESTRICT)
  const users = await User.findAll({ where: { email: createdEmails } });
  for (const u of users) {
    await Category.destroy({ where: { userId: u.id } });
    await User.destroy({ where: { id: u.id } });
  }
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

const validUser = (email) => ({ name: 'Pengguna Uji', email, password: 'rahasia123' });

test('Register: berhasil 201, password tidak bocor, 14 kategori bawaan dibuat', async () => {
  const email = newEmail('reg');
  const res = await call('POST', '/auth/register', validUser(email));
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.user.email, email);
  assert.ok(res.body.data.user.id);
  assert.strictEqual(JSON.stringify(res.body).includes('password'), false);

  const cats = await Category.findAll({ where: { userId: res.body.data.user.id } });
  assert.strictEqual(cats.length, DEFAULT_CATEGORIES.length);
  assert.ok(cats.every((c) => c.isDefault === true));
  assert.ok(cats.some((c) => c.type === 'INCOME') && cats.some((c) => c.type === 'EXPENSE'));

  // Kata sandi tersimpan sebagai hash bcrypt, bukan teks biasa
  const stored = await User.unscoped().findOne({ where: { email } });
  assert.match(stored.passwordHash, /^\$2[aby]\$/);
  assert.notStrictEqual(stored.passwordHash, 'rahasia123');
});

test('Register: email duplikat (beda huruf besar/kecil) ditolak 409', async () => {
  const email = newEmail('dup');
  assert.strictEqual((await call('POST', '/auth/register', validUser(email))).status, 201);
  const res = await call('POST', '/auth/register', validUser(email.toUpperCase()));
  assert.strictEqual(res.status, 409);
  assert.strictEqual(res.body.code, 'EMAIL_ALREADY_EXISTS');
  assert.strictEqual(res.body.errors[0].field, 'email');
});

test('Register: validasi email, kata sandi < 8, dan nama kosong ditolak 400', async () => {
  const res = await call('POST', '/auth/register', {
    name: '   ',
    email: 'bukan-email',
    password: 'pendek',
  });
  assert.strictEqual(res.status, 400);
  assert.strictEqual(res.body.code, 'VALIDATION_ERROR');
  const fields = res.body.errors.map((e) => e.field).sort();
  assert.deepStrictEqual(fields, ['email', 'name', 'password']);
  assert.strictEqual(
    res.body.errors.find((e) => e.field === 'password').message,
    'Kata sandi minimal 8 karakter'
  );
});

test('Register: body kosong dan JSON rusak ditolak 400', async () => {
  const empty = await call('POST', '/auth/register', {});
  assert.strictEqual(empty.status, 400);
  assert.strictEqual(empty.body.errors.length, 3);

  const raw = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{rusak',
  });
  assert.strictEqual(raw.status, 400);
  assert.strictEqual((await raw.json()).code, 'INVALID_JSON');
});

test('Login: berhasil mengembalikan token JWT; kredensial salah memberi pesan umum 401', async () => {
  const email = newEmail('login');
  await call('POST', '/auth/register', validUser(email));

  const ok = await call('POST', '/auth/login', { email: email.toUpperCase(), password: 'rahasia123' });
  assert.strictEqual(ok.status, 200);
  assert.ok(ok.body.data.token);
  assert.strictEqual(ok.body.data.tokenType, 'Bearer');
  const payload = jwt.verify(ok.body.data.token, env.jwt.secret);
  assert.strictEqual(payload.sub, ok.body.data.user.id);
  assert.ok(payload.exp > payload.iat);

  const wrongPass = await call('POST', '/auth/login', { email, password: 'salahsalah' });
  const wrongEmail = await call('POST', '/auth/login', {
    email: `tidakada_${stamp}@moneva.test`,
    password: 'rahasia123',
  });
  assert.strictEqual(wrongPass.status, 401);
  assert.strictEqual(wrongEmail.status, 401);
  assert.strictEqual(wrongPass.body.message, 'Email atau kata sandi salah');
  assert.strictEqual(wrongPass.body.message, wrongEmail.body.message);
  assert.strictEqual(wrongPass.body.code, wrongEmail.body.code);
});

test('Ubah kata sandi: butuh token valid', async () => {
  const body = { oldPassword: 'rahasia123', newPassword: 'barubaru123' };
  const noToken = await call('PUT', '/auth/password', body);
  assert.strictEqual(noToken.status, 401);
  assert.strictEqual(noToken.body.code, 'UNAUTHORIZED');

  const badToken = await call('PUT', '/auth/password', body, 'token.palsu.sekali');
  assert.strictEqual(badToken.status, 401);
  assert.strictEqual(badToken.body.code, 'INVALID_TOKEN');

  const expired = jwt.sign({}, env.jwt.secret, {
    subject: '00000000-0000-4000-8000-000000000000',
    expiresIn: -10,
  });
  const exp = await call('PUT', '/auth/password', body, expired);
  assert.strictEqual(exp.status, 401);
  assert.strictEqual(exp.body.code, 'TOKEN_EXPIRED');
});

test('Ubah kata sandi: alur lengkap (sandi lama salah, validasi, berhasil, login ulang)', async () => {
  const email = newEmail('pwd');
  await call('POST', '/auth/register', validUser(email));
  const { body: login } = await call('POST', '/auth/login', { email, password: 'rahasia123' });
  const token = login.data.token;

  const wrongOld = await call('PUT', '/auth/password', { oldPassword: 'salah12345', newPassword: 'barubaru123' }, token);
  assert.strictEqual(wrongOld.status, 400);
  assert.strictEqual(wrongOld.body.code, 'INVALID_OLD_PASSWORD');

  const tooShort = await call('PUT', '/auth/password', { oldPassword: 'rahasia123', newPassword: 'pendek' }, token);
  assert.strictEqual(tooShort.status, 400);
  assert.strictEqual(tooShort.body.errors[0].field, 'newPassword');

  const same = await call('PUT', '/auth/password', { oldPassword: 'rahasia123', newPassword: 'rahasia123' }, token);
  assert.strictEqual(same.status, 400);
  assert.strictEqual(same.body.errors[0].field, 'newPassword');

  const ok = await call('PUT', '/auth/password', { oldPassword: 'rahasia123', newPassword: 'barubaru123' }, token);
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.body.success, true);

  assert.strictEqual((await call('POST', '/auth/login', { email, password: 'rahasia123' })).status, 401);
  assert.strictEqual((await call('POST', '/auth/login', { email, password: 'barubaru123' })).status, 200);
});
