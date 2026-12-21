const test = require('node:test');
const assert = require('node:assert');
const { Transaction } = require('../src/models');
const { startServer, call, createUser, createSource, cleanup } = require('./helpers');

let A;
let B;

const balanceOf = async (token, id) => {
  const res = await call('GET', '/sources', undefined, token);
  return res.body.data.sources.find((s) => s.id === id).currentBalance;
};

test.before(async () => {
  await startServer();
  A = await createUser('trfA');
  B = await createUser('trfB');
});
test.after(cleanup);

test('Transfer: wajib login', async () => {
  assert.strictEqual((await call('GET', '/transfers')).status, 401);
  assert.strictEqual((await call('POST', '/transfers', {})).status, 401);
});

test('Transfer: validasi asal = tujuan, nominal <= 0, biaya admin negatif, tanggal invalid', async () => {
  const s1 = await createSource(A.token, 'BCA Val', 500000);
  const same = await call(
    'POST',
    '/transfers',
    { fromSourceId: s1.id, toSourceId: s1.id, amount: 10000, transferDate: '2026-12-20' },
    A.token
  );
  assert.strictEqual(same.status, 400);
  assert.strictEqual(same.body.errors[0].field, 'toSourceId');

  const bad = await call(
    'POST',
    '/transfers',
    {
      fromSourceId: s1.id,
      toSourceId: 'bukan-uuid',
      amount: 0,
      adminFee: -100,
      transferDate: '2026-02-30',
    },
    A.token
  );
  assert.strictEqual(bad.status, 400);
  assert.deepStrictEqual(
    bad.body.errors.map((e) => e.field).sort(),
    ['adminFee', 'amount', 'toSourceId', 'transferDate']
  );
});

test('Transfer atomik tanpa & dengan biaya admin + tidak masuk laporan arus kas', async () => {
  const U = await createUser('trfOk');
  const bank = await createSource(U.token, 'Bank', 1000000);
  const wallet = await createSource(U.token, 'GoPay', 200000, 'EWALLET');

  // Tanpa biaya admin
  const t1 = await call(
    'POST',
    '/transfers',
    { fromSourceId: bank.id, toSourceId: wallet.id, amount: 300000, transferDate: '2026-12-10', note: 'Top up' },
    U.token
  );
  assert.strictEqual(t1.status, 201);
  assert.strictEqual(t1.body.data.amount, 300000);
  assert.strictEqual(t1.body.data.adminFee, 0);
  assert.strictEqual(t1.body.data.totalDebit, 300000);
  assert.strictEqual(t1.body.data.feeTransactionId, null);
  assert.strictEqual(await balanceOf(U.token, bank.id), 700000);
  assert.strictEqual(await balanceOf(U.token, wallet.id), 500000);

  // Dengan biaya admin 2.500 (mencatat transaksi EXPENSE terpisah di sumber asal)
  const t2 = await call(
    'POST',
    '/transfers',
    {
      fromSourceId: bank.id,
      toSourceId: wallet.id,
      amount: 100000,
      adminFee: 2500,
      transferDate: '2026-12-11',
      note: 'Top up cepat',
    },
    U.token
  );
  assert.strictEqual(t2.status, 201);
  assert.strictEqual(t2.body.data.adminFee, 2500);
  assert.strictEqual(t2.body.data.totalDebit, 102500);
  assert.ok(t2.body.data.feeTransactionId);
  assert.strictEqual(await balanceOf(U.token, bank.id), 597500);
  assert.strictEqual(await balanceOf(U.token, wallet.id), 600000);

  // Transfer tidak dihitung di laporan arus kas (hanya transaksi biaya admin EXPENSE 2.500)
  const report = await call('GET', '/reports/summary?from=2026-12-01&to=2026-12-31', undefined, U.token);
  assert.strictEqual(report.status, 200);
  assert.strictEqual(report.body.data.totalIncome, 0);
  assert.strictEqual(report.body.data.totalExpense, 2500);
  assert.strictEqual(report.body.data.netCashflow, -2500);

  // Riwayat terurut terbaru lebih dulu + filter sourceId
  const list = await call('GET', '/transfers', undefined, U.token);
  assert.strictEqual(list.status, 200);
  assert.strictEqual(list.body.pagination.totalItems, 2);
  assert.deepStrictEqual(list.body.data.map((x) => x.transferDate), ['2026-12-11', '2026-12-10']);

  // Sumber uang milik orang lain -> 404
  const bSource = await createSource(B.token, 'Milik B', 100000);
  assert.strictEqual(
    (
      await call(
        'POST',
        '/transfers',
        { fromSourceId: bank.id, toSourceId: bSource.id, amount: 1000, transferDate: '2026-12-12' },
        U.token
      )
    ).status,
    404
  );

  // Sumber uang arsip -> 409 SOURCE_INACTIVE
  const unused = await createSource(U.token, 'Arsip', 0);
  await call('PUT', `/sources/${unused.id}`, { isActive: false }, U.token);
  const inactive = await call(
    'POST',
    '/transfers',
    { fromSourceId: bank.id, toSourceId: unused.id, amount: 1000, transferDate: '2026-12-12' },
    U.token
  );
  assert.strictEqual(inactive.status, 409);
  assert.strictEqual(inactive.body.code, 'SOURCE_INACTIVE');
});

test('Transfer overdraft: amount + adminFee melebihi saldo -> 409 INSUFFICIENT_BALANCE, confirmOverdraft:true lanjut', async () => {
  const U = await createUser('trfOver');
  const s1 = await createSource(U.token, 'S1', 100000);
  const s2 = await createSource(U.token, 'S2', 0);

  const blocked = await call(
    'POST',
    '/transfers',
    { fromSourceId: s1.id, toSourceId: s2.id, amount: 100000, adminFee: 2500, transferDate: '2026-12-15' },
    U.token
  );
  assert.strictEqual(blocked.status, 409);
  assert.strictEqual(blocked.body.code, 'INSUFFICIENT_BALANCE');
  assert.strictEqual(blocked.body.details.shortfall, 2500);
  assert.strictEqual(await balanceOf(U.token, s1.id), 100000);
  assert.strictEqual(await balanceOf(U.token, s2.id), 0);

  const ok = await call(
    'POST',
    '/transfers',
    {
      fromSourceId: s1.id,
      toSourceId: s2.id,
      amount: 100000,
      adminFee: 2500,
      transferDate: '2026-12-15',
      confirmOverdraft: true,
    },
    U.token
  );
  assert.strictEqual(ok.status, 201);
  assert.strictEqual(await balanceOf(U.token, s1.id), -2500);
  assert.strictEqual(await balanceOf(U.token, s2.id), 100000);
});

test('Ubah & hapus transfer: sinkronisasi biaya admin, rollback FK aman, isolasi user', async () => {
  const U = await createUser('trfMut');
  const s1 = await createSource(U.token, 'Asal', 500000);
  const s2 = await createSource(U.token, 'Tujuan', 0);
  const s3 = await createSource(U.token, 'Cadangan', 100000);

  // Buat tanpa biaya admin
  const created = await call(
    'POST',
    '/transfers',
    { fromSourceId: s1.id, toSourceId: s2.id, amount: 200000, transferDate: '2026-12-01', note: 'awal' },
    U.token
  );
  const id = created.body.data.id;
  assert.strictEqual(created.body.data.feeTransactionId, null);

  // Update: tambah biaya admin 5.000 & ubah nominal jadi 300.000 (tidak double-count nominal lama)
  const u1 = await call('PUT', `/transfers/${id}`, { amount: 300000, adminFee: 5000 }, U.token);
  assert.strictEqual(u1.status, 200);
  assert.ok(u1.body.data.feeTransactionId);
  assert.strictEqual(await balanceOf(U.token, s1.id), 195000);
  assert.strictEqual(await balanceOf(U.token, s2.id), 300000);

  // Update: naikkan melebihi saldo (total 500.000 tersedia) -> 409
  const over = await call('PUT', `/transfers/${id}`, { amount: 500000, adminFee: 1 }, U.token);
  assert.strictEqual(over.status, 409);
  assert.strictEqual(over.body.code, 'INSUFFICIENT_BALANCE');

  // Update: pindah tujuan ke s3 dan ubah biaya admin jadi 3.000
  const u2 = await call('PUT', `/transfers/${id}`, { toSourceId: s3.id, adminFee: 3000 }, U.token);
  assert.strictEqual(u2.status, 200);
  assert.strictEqual(await balanceOf(U.token, s1.id), 197000);
  assert.strictEqual(await balanceOf(U.token, s2.id), 0);
  assert.strictEqual(await balanceOf(U.token, s3.id), 400000);
  assert.strictEqual(await Transaction.count({ where: { transferId: id } }), 1);

  // Update: ubah biaya admin jadi 0 -> transaksi biaya admin ikut terhapus
  const u3 = await call('PUT', `/transfers/${id}`, { adminFee: 0 }, U.token);
  assert.strictEqual(u3.status, 200);
  assert.strictEqual(u3.body.data.feeTransactionId, null);
  assert.strictEqual(await balanceOf(U.token, s1.id), 200000);
  assert.strictEqual(await Transaction.count({ where: { transferId: id } }), 0);

  // Update: sumber sama ditolak 400; isolasi user B -> 404
  assert.strictEqual((await call('PUT', `/transfers/${id}`, { toSourceId: s1.id }, U.token)).status, 400);
  assert.strictEqual((await call('PUT', `/transfers/${id}`, { amount: 1 }, B.token)).status, 404);
  assert.strictEqual((await call('DELETE', `/transfers/${id}`, undefined, B.token)).status, 404);

  // Tambah biaya admin lagi, lalu hapus transfer -> biaya admin ikut terhapus tanpa error FK
  await call('PUT', `/transfers/${id}`, { adminFee: 2500 }, U.token);
  assert.strictEqual(await Transaction.count({ where: { transferId: id } }), 1);
  const del = await call('DELETE', `/transfers/${id}`, undefined, U.token);
  assert.strictEqual(del.status, 200);
  assert.strictEqual(await Transaction.count({ where: { transferId: id } }), 0);
  assert.strictEqual(await balanceOf(U.token, s1.id), 500000);
  assert.strictEqual(await balanceOf(U.token, s3.id), 100000);
  assert.strictEqual((await call('DELETE', `/transfers/${id}`, undefined, U.token)).status, 404);
});
