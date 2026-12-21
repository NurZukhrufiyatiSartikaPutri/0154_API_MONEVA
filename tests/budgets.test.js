const test = require('node:test');
const assert = require('node:assert');
const { startServer, call, createUser, createSource, findCategory, cleanup } = require('./helpers');

let A;
let B;

test.before(async () => {
  await startServer();
  A = await createUser('bdgA');
  B = await createUser('bdgB');
});
test.after(cleanup);

test('Anggaran: wajib login', async () => {
  assert.strictEqual((await call('GET', '/budgets')).status, 401);
  assert.strictEqual((await call('POST', '/budgets', {})).status, 401);
});

test('Anggaran: buat, validasi tipe kategori & duplikat, normalisasi YYYY-MM -> YYYY-MM-01', async () => {
  const makan = await findCategory(A.userId, 'Makanan & Minuman', 'EXPENSE');
  const gaji = await findCategory(A.userId, 'Gaji', 'INCOME');

  const ok = await call(
    'POST',
    '/budgets',
    { categoryId: makan.id, limitAmount: 1000000, periodMonth: '2026-12' },
    A.token
  );
  assert.strictEqual(ok.status, 201);
  assert.strictEqual(ok.body.data.periodMonth, '2026-12-01');
  assert.strictEqual(ok.body.data.month, '2026-12');
  assert.strictEqual(ok.body.data.alertThreshold, 80);
  assert.strictEqual(ok.body.data.usedAmount, 0);
  assert.strictEqual(ok.body.data.remainingAmount, 1000000);
  assert.strictEqual(ok.body.data.usedPercent, 0);
  assert.strictEqual(ok.body.data.status, 'SAFE');

  // Duplikat kategori & bulan (dikirim sebagai YYYY-MM-01) -> 409
  const dup = await call(
    'POST',
    '/budgets',
    { categoryId: makan.id, limitAmount: 500000, periodMonth: '2026-12-01' },
    A.token
  );
  assert.strictEqual(dup.status, 409);
  assert.strictEqual(dup.body.code, 'BUDGET_ALREADY_EXISTS');

  // Kategori INCOME ditolak 400
  const wrongType = await call(
    'POST',
    '/budgets',
    { categoryId: gaji.id, limitAmount: 500000, periodMonth: '2026-12' },
    A.token
  );
  assert.strictEqual(wrongType.status, 400);
  assert.strictEqual(wrongType.body.code, 'CATEGORY_TYPE_MISMATCH');

  // Bulan yang berbeda untuk kategori sama diperbolehkan
  const nextMonth = await call(
    'POST',
    '/budgets',
    { categoryId: makan.id, limitAmount: 1200000, periodMonth: '2027-01-01', alertThreshold: 75 },
    A.token
  );
  assert.strictEqual(nextMonth.status, 201);
  assert.strictEqual(nextMonth.body.data.alertThreshold, 75);

  // Validasi format bulan & batas
  const bad = await call(
    'POST',
    '/budgets',
    { categoryId: makan.id, limitAmount: 0, periodMonth: '2026-12-15', alertThreshold: 120 },
    A.token
  );
  assert.strictEqual(bad.status, 400);
  assert.deepStrictEqual(
    bad.body.errors.map((e) => e.field).sort(),
    ['alertThreshold', 'limitAmount', 'periodMonth']
  );
});

test('Anggaran: progres multi-sumber, status SAFE / NEAR_LIMIT / EXCEEDED, ubah & hapus, isolasi user', async () => {
  const U = await createUser('bdgProg');
  const s1 = await createSource(U.token, 'Bank', 5000000);
  const s2 = await createSource(U.token, 'Dompet', 5000000, 'EWALLET');
  const makan = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const transport = await findCategory(U.userId, 'Transportasi', 'EXPENSE');
  const hiburan = await findCategory(U.userId, 'Hiburan', 'EXPENSE');

  const bMakan = (await call('POST', '/budgets', { categoryId: makan.id, limitAmount: 1000000, periodMonth: '2026-12', alertThreshold: 80 }, U.token)).body.data;
  await call('POST', '/budgets', { categoryId: transport.id, limitAmount: 200000, periodMonth: '2026-12' }, U.token);
  await call('POST', '/budgets', { categoryId: hiburan.id, limitAmount: 300000, periodMonth: '2026-12' }, U.token);

  // Pengeluaran lintas sumber uang
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 500000, sourceId: s1.id, categoryId: makan.id, trxDate: '2026-12-02' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 350000, sourceId: s2.id, categoryId: makan.id, trxDate: '2026-12-05' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 50000, sourceId: s1.id, categoryId: transport.id, trxDate: '2026-12-06' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 350000, sourceId: s1.id, categoryId: hiburan.id, trxDate: '2026-12-07' }, U.token);

  const list = await call('GET', '/budgets?month=2026-12', undefined, U.token);
  assert.strictEqual(list.status, 200);
  const byCat = Object.fromEntries(list.body.data.budgets.map((b) => [b.category.name, b]));
  assert.strictEqual(byCat['Makanan & Minuman'].usedAmount, 850000);
  assert.strictEqual(byCat['Makanan & Minuman'].remainingAmount, 150000);
  assert.strictEqual(byCat['Makanan & Minuman'].usedPercent, 85);
  assert.strictEqual(byCat['Makanan & Minuman'].status, 'NEAR_LIMIT');
  assert.strictEqual(byCat['Transportasi'].status, 'SAFE');
  assert.strictEqual(byCat['Hiburan'].status, 'EXCEEDED');
  assert.strictEqual(byCat['Hiburan'].remainingAmount, -50000);

  // Update batas anggaran -> status otomatis berubah ke SAFE
  const upd = await call('PUT', `/budgets/${bMakan.id}`, { limitAmount: 2000000, alertThreshold: 90 }, U.token);
  assert.strictEqual(upd.status, 200);
  assert.strictEqual(upd.body.data.status, 'SAFE');
  assert.strictEqual(upd.body.data.usedPercent, 42);
  assert.strictEqual((await call('PUT', `/budgets/${bMakan.id}`, {}, U.token)).status, 400);

  // Isolasi user B
  assert.strictEqual((await call('GET', '/budgets?month=2026-12', undefined, B.token)).body.data.budgets.length, 0);
  assert.strictEqual((await call('PUT', `/budgets/${bMakan.id}`, { limitAmount: 10 }, B.token)).status, 404);
  assert.strictEqual((await call('DELETE', `/budgets/${bMakan.id}`, undefined, B.token)).status, 404);

  // Hapus
  assert.strictEqual((await call('DELETE', `/budgets/${bMakan.id}`, undefined, U.token)).status, 200);
  assert.strictEqual((await call('DELETE', `/budgets/${bMakan.id}`, undefined, U.token)).status, 404);
  assert.strictEqual((await call('GET', '/budgets?month=2026-13', undefined, U.token)).status, 400);
});
