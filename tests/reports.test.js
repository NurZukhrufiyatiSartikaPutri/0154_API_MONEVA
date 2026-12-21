const test = require('node:test');
const assert = require('node:assert');
const { startServer, call, createUser, createSource, findCategory, cleanup } = require('./helpers');

let U;
let B;
let bank;
let wallet;

test.before(async () => {
  await startServer();
  U = await createUser('rptA');
  B = await createUser('rptB');
  bank = await createSource(U.token, 'Bank', 10000000);
  wallet = await createSource(U.token, 'E-Wallet', 5000000, 'EWALLET');
  const gaji = await findCategory(U.userId, 'Gaji', 'INCOME');
  const makan = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const transport = await findCategory(U.userId, 'Transportasi', 'EXPENSE');

  await call('POST', '/transactions', { type: 'INCOME', amount: 5000000, sourceId: bank.id, categoryId: gaji.id, trxDate: '2026-11-01' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 300000, sourceId: bank.id, categoryId: makan.id, trxDate: '2026-11-02' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 100000, sourceId: wallet.id, categoryId: transport.id, trxDate: '2026-11-09' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 100000, sourceId: wallet.id, categoryId: makan.id, trxDate: '2026-12-01' }, U.token);

  // Transfer tanpa biaya admin & setoran tabungan TIDAK BOLEH masuk laporan
  await call('POST', '/transfers', { fromSourceId: bank.id, toSourceId: wallet.id, amount: 2000000, adminFee: 0, transferDate: '2026-11-05' }, U.token);
  await call('POST', '/savings-goals', { name: 'Laptop', targetAmount: 8000000, initialAmount: 1000000 }, U.token);
});
test.after(cleanup);

test('Laporan: wajib login', async () => {
  assert.strictEqual((await call('GET', '/reports/summary')).status, 401);
  assert.strictEqual((await call('GET', '/reports/by-category')).status, 401);
  assert.strictEqual((await call('GET', '/reports/trend')).status, 401);
});

test('Laporan summary: hitung pemasukan, pengeluaran, selisih, filter sourceId, tanpa transfer/tabungan', async () => {
  const res = await call('GET', '/reports/summary?from=2026-11-01&to=2026-11-30', undefined, U.token);
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(res.body.data, {
    period: { from: '2026-11-01', to: '2026-11-30' },
    sourceId: null,
    totalIncome: 5000000,
    totalExpense: 400000,
    netCashflow: 4600000,
    transactionCount: 3,
    isEmpty: false,
  });

  const bySrc = await call('GET', `/reports/summary?from=2026-11-01&to=2026-11-30&sourceId=${wallet.id}`, undefined, U.token);
  assert.strictEqual(bySrc.body.data.totalIncome, 0);
  assert.strictEqual(bySrc.body.data.totalExpense, 100000);
  assert.strictEqual(bySrc.body.data.netCashflow, -100000);

  const empty = await call('GET', '/reports/summary?from=2025-01-01&to=2025-01-31', undefined, U.token);
  assert.strictEqual(empty.body.data.isEmpty, true);
  assert.strictEqual(empty.body.data.transactionCount, 0);

  // sourceId milik orang lain -> 404
  const bSrc = await createSource(B.token, 'Milik B', 0);
  assert.strictEqual((await call('GET', `/reports/summary?sourceId=${bSrc.id}`, undefined, U.token)).status, 404);
});

test('Laporan by-category: urut terbesar, persentase akurat, dukung type INCOME', async () => {
  const exp = await call('GET', '/reports/by-category?from=2026-11-01&to=2026-11-30', undefined, U.token);
  assert.strictEqual(exp.status, 200);
  assert.strictEqual(exp.body.data.type, 'EXPENSE');
  assert.strictEqual(exp.body.data.totalAmount, 400000);
  assert.strictEqual(exp.body.data.items.length, 2);
  assert.strictEqual(exp.body.data.items[0].categoryName, 'Makanan & Minuman');
  assert.strictEqual(exp.body.data.items[0].percentage, 75);
  assert.strictEqual(exp.body.data.items[1].categoryName, 'Transportasi');
  assert.strictEqual(exp.body.data.items[1].percentage, 25);

  const inc = await call('GET', '/reports/by-category?from=2026-11-01&to=2026-11-30&type=INCOME', undefined, U.token);
  assert.strictEqual(inc.body.data.totalAmount, 5000000);
  assert.strictEqual(inc.body.data.items[0].categoryName, 'Gaji');
  assert.strictEqual(inc.body.data.items[0].percentage, 100);
});

test('Laporan trend: groupBy day, week, month + default bulan berjalan & validasi', async () => {
  const day = await call('GET', '/reports/trend?from=2026-11-01&to=2026-11-30&groupBy=day', undefined, U.token);
  assert.strictEqual(day.status, 200);
  assert.deepStrictEqual(day.body.data.items.map((x) => x.period), ['2026-11-01', '2026-11-02', '2026-11-09']);

  const week = await call('GET', '/reports/trend?from=2026-11-01&to=2026-11-30&groupBy=week', undefined, U.token);
  assert.strictEqual(week.status, 200);
  assert.strictEqual(week.body.data.items.length, 3); // 2026-10-26, 2026-11-02, 2026-11-09

  const month = await call('GET', '/reports/trend?from=2026-11-01&to=2026-12-31&groupBy=month', undefined, U.token);
  assert.strictEqual(month.status, 200);
  assert.deepStrictEqual(month.body.data.items.map((x) => x.period), ['2026-11', '2026-12']);
  assert.strictEqual(month.body.data.items[0].totalExpense, 400000);
  assert.strictEqual(month.body.data.items[1].totalExpense, 100000);

  // Default tanpa parameter -> tidak error
  const def = await call('GET', '/reports/summary', undefined, U.token);
  assert.strictEqual(def.status, 200);
  assert.ok(def.body.data.period.from && def.body.data.period.to);

  // Isolasi user B: laporan kosong
  const bSum = await call('GET', '/reports/summary?from=2026-11-01&to=2026-12-31', undefined, B.token);
  assert.strictEqual(bSum.body.data.isEmpty, true);

  // Validasi
  assert.strictEqual((await call('GET', '/reports/trend?groupBy=year', undefined, U.token)).status, 400);
  assert.strictEqual((await call('GET', '/reports/summary?from=2026-12-10&to=2026-12-01', undefined, U.token)).status, 400);
});
