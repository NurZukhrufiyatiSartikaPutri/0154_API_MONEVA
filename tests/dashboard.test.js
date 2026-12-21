const test = require('node:test');
const assert = require('node:assert');
const { currentMonthStr, todayStr } = require('../src/utils/date');
const { startServer, call, createUser, createSource, findCategory, cleanup } = require('./helpers');

let U;
let B;

test.before(async () => {
  await startServer();
  U = await createUser('dshA');
  B = await createUser('dshB');
});
test.after(cleanup);

test('Dashboard: wajib login', async () => {
  assert.strictEqual((await call('GET', '/dashboard')).status, 401);
});

test('Dashboard: menampilkan saldo aktif, ringkasan bulan ini, anggaran kritis, 5 transaksi terbaru, dan target berjalan', async () => {
  const month = currentMonthStr();
  const today = todayStr();
  const bank = await createSource(U.token, 'BCA', 2000000);
  const gaji = await findCategory(U.userId, 'Gaji', 'INCOME');
  const makan = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const transport = await findCategory(U.userId, 'Transportasi', 'EXPENSE');

  // Anggaran bulan berjalan: makan (akan NEAR_LIMIT 85%), transport (SAFE 10%)
  await call('POST', '/budgets', { categoryId: makan.id, limitAmount: 1000000, periodMonth: month }, U.token);
  await call('POST', '/budgets', { categoryId: transport.id, limitAmount: 1000000, periodMonth: month }, U.token);

  // 6 transaksi bulan berjalan (dashboard hanya menampilkan 5 terbaru)
  await call('POST', '/transactions', { type: 'INCOME', amount: 3000000, sourceId: bank.id, categoryId: gaji.id, trxDate: today, note: 't1' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 100000, sourceId: bank.id, categoryId: transport.id, trxDate: today, note: 't2' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 250000, sourceId: bank.id, categoryId: makan.id, trxDate: today, note: 't3' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 200000, sourceId: bank.id, categoryId: makan.id, trxDate: today, note: 't4' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 200000, sourceId: bank.id, categoryId: makan.id, trxDate: today, note: 't5' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 200000, sourceId: bank.id, categoryId: makan.id, trxDate: today, note: 't6' }, U.token);

  // 2 target tabungan: 1 berjalan, 1 tercapai (hanya yang berjalan tampil)
  await call('POST', '/savings-goals', { name: 'Laptop', targetAmount: 5000000, initialAmount: 1000000 }, U.token);
  await call('POST', '/savings-goals', { name: 'Mouse', targetAmount: 200000, initialAmount: 200000 }, U.token);

  const res = await call('GET', '/dashboard', undefined, U.token);
  assert.strictEqual(res.status, 200);
  const d = res.body.data;
  assert.strictEqual(d.totalBalance, 2000000 + 3000000 - 950000); // 4.050.000
  assert.strictEqual(d.sources.length, 1);
  assert.deepStrictEqual(d.monthlySummary, {
    month,
    totalIncome: 3000000,
    totalExpense: 950000,
    netCashflow: 2050000,
  });
  assert.strictEqual(d.budgetAlerts.length, 1);
  assert.strictEqual(d.budgetAlerts[0].category.name, 'Makanan & Minuman');
  assert.strictEqual(d.budgetAlerts[0].status, 'NEAR_LIMIT');
  assert.strictEqual(d.recentTransactions.length, 5);
  assert.strictEqual(d.activeSavingsGoals.length, 1);
  assert.strictEqual(d.activeSavingsGoals[0].name, 'Laptop');

  // Isolasi user B: dashboard kosong
  const bDash = await call('GET', '/dashboard', undefined, B.token);
  assert.strictEqual(bDash.status, 200);
  assert.strictEqual(bDash.body.data.totalBalance, 0);
  assert.strictEqual(bDash.body.data.sources.length, 0);
  assert.strictEqual(bDash.body.data.budgetAlerts.length, 0);
  assert.strictEqual(bDash.body.data.recentTransactions.length, 0);
  assert.strictEqual(bDash.body.data.activeSavingsGoals.length, 0);
});
