const test = require('node:test');
const assert = require('node:assert');
const { Budget, Transfer, Transaction } = require('../src/models');
const { startServer, call, createUser, createSource, findCategory, cleanup } = require('./helpers');

let A;
let B;
let bank;
let wallet;
let gaji;
let makan;
let transport;

const income = (extra = {}) => ({ type: 'INCOME', amount: 100000, sourceId: bank.id, categoryId: gaji.id, trxDate: '2026-12-01', ...extra });
const expense = (extra = {}) => ({ type: 'EXPENSE', amount: 10000, sourceId: bank.id, categoryId: makan.id, trxDate: '2026-12-01', ...extra });
const balanceOf = async (token, id) => {
  const res = await call('GET', '/sources', undefined, token);
  return res.body.data.sources.find((s) => s.id === id).currentBalance;
};

test.before(async () => {
  await startServer();
  A = await createUser('trxA');
  B = await createUser('trxB');
  bank = await createSource(A.token, 'Bank A', 100000);
  wallet = await createSource(A.token, 'Dompet A', 0, 'EWALLET');
  gaji = await findCategory(A.userId, 'Gaji', 'INCOME');
  makan = await findCategory(A.userId, 'Makanan & Minuman', 'EXPENSE');
  transport = await findCategory(A.userId, 'Transportasi', 'EXPENSE');
});
test.after(cleanup);

test('Transaksi: wajib login', async () => {
  assert.strictEqual((await call('GET', '/transactions')).status, 401);
  assert.strictEqual((await call('POST', '/transactions', income())).status, 401);
});

test('Catat pemasukan: 201, saldo bertambah, budgetAlert null', async () => {
  const res = await call('POST', '/transactions', income({ amount: 400000, note: 'Gaji Desember' }), A.token);
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.type, 'INCOME');
  assert.strictEqual(res.body.data.amount, 400000);
  assert.strictEqual(res.body.data.trxDate, '2026-12-01');
  assert.strictEqual(res.body.data.note, 'Gaji Desember');
  assert.strictEqual(res.body.data.source.name, 'Bank A');
  assert.strictEqual(res.body.data.category.name, 'Gaji');
  assert.strictEqual(res.body.data.transferId, null);
  assert.ok('budgetAlert' in res.body);
  assert.strictEqual(res.body.budgetAlert, null);
  assert.strictEqual(await balanceOf(A.token, bank.id), 500000);
});

test('Catat pengeluaran: saldo berkurang; catatan kosong menjadi null', async () => {
  const res = await call('POST', '/transactions', expense({ amount: 50000, note: '   ' }), A.token);
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.note, null);
  assert.strictEqual(await balanceOf(A.token, bank.id), 450000);
});

test('Validasi nominal: nol, negatif, non-numerik, desimal berlebih, hilang (REQ-TRX-9)', async () => {
  for (const amount of [0, -5000, 'abc', '15000', 10.123, null]) {
    const res = await call('POST', '/transactions', expense({ amount }), A.token);
    assert.strictEqual(res.status, 400, `amount=${JSON.stringify(amount)}`);
    assert.strictEqual(res.body.code, 'VALIDATION_ERROR');
    assert.strictEqual(res.body.errors[0].field, 'amount');
  }
  const { amount, ...noAmount } = expense();
  const missing = await call('POST', '/transactions', noAmount, A.token);
  assert.strictEqual(missing.status, 400);
  assert.strictEqual(missing.body.errors[0].message, 'Nominal harus berupa angka');
  assert.strictEqual((await call('POST', '/transactions', expense({ amount: 0 }), A.token)).body.errors[0].message, 'Nominal harus lebih dari 0');
});

test('Validasi field lain: tipe, tanggal, ID, catatan terlalu panjang', async () => {
  const res = await call('POST', '/transactions', { type: 'LAIN', amount: 1000, sourceId: 'x', categoryId: 'y', trxDate: '2026-02-30', note: 'a'.repeat(256) }, A.token);
  assert.strictEqual(res.status, 400);
  assert.deepStrictEqual(res.body.errors.map((e) => e.field).sort(), ['categoryId', 'note', 'sourceId', 'trxDate', 'type']);
  assert.strictEqual((await call('POST', '/transactions', expense({ trxDate: '01/12/2026' }), A.token)).status, 400);
});

test('Kategori harus sesuai tipe; sumber/kategori milik orang lain atau tak ada -> 404', async () => {
  const mismatch = await call('POST', '/transactions', expense({ categoryId: gaji.id }), A.token);
  assert.strictEqual(mismatch.status, 400);
  assert.strictEqual(mismatch.body.code, 'CATEGORY_TYPE_MISMATCH');
  assert.strictEqual(mismatch.body.errors[0].field, 'categoryId');

  const bSource = await createSource(B.token, 'Bank B', 1000);
  const bCat = await findCategory(B.userId, 'Makanan & Minuman', 'EXPENSE');
  const foreignSource = await call('POST', '/transactions', expense({ sourceId: bSource.id }), A.token);
  assert.strictEqual(foreignSource.status, 404);
  assert.strictEqual(foreignSource.body.code, 'SOURCE_NOT_FOUND');
  const foreignCat = await call('POST', '/transactions', expense({ categoryId: bCat.id }), A.token);
  assert.strictEqual(foreignCat.status, 404);
  assert.strictEqual(foreignCat.body.code, 'CATEGORY_NOT_FOUND');
});

test('Overdraft: melebihi saldo -> 409 INSUFFICIENT_BALANCE; confirmOverdraft:true tetap tersimpan (REQ-TRX-8)', async () => {
  const U = await createUser('trxOver');
  const src = await createSource(U.token, 'Kas', 100000);
  const cat = await findCategory(U.userId, 'Belanja', 'EXPENSE');
  const body = { type: 'EXPENSE', amount: 150000, sourceId: src.id, categoryId: cat.id, trxDate: '2026-12-10' };

  const blocked = await call('POST', '/transactions', body, U.token);
  assert.strictEqual(blocked.status, 409);
  assert.strictEqual(blocked.body.code, 'INSUFFICIENT_BALANCE');
  assert.deepStrictEqual(blocked.body.details, { currentBalance: 100000, amount: 150000, shortfall: 50000 });
  assert.strictEqual(await balanceOf(U.token, src.id), 100000); // tidak tersimpan

  const exact = await call('POST', '/transactions', { ...body, amount: 100000 }, U.token);
  assert.strictEqual(exact.status, 201); // tepat sama dengan saldo tidak dianggap overdraft
  const again = await call('POST', '/transactions', { ...body, amount: 1 }, U.token);
  assert.strictEqual(again.status, 409);

  const confirmed = await call('POST', '/transactions', { ...body, amount: 25000, confirmOverdraft: true }, U.token);
  assert.strictEqual(confirmed.status, 201);
  assert.strictEqual(await balanceOf(U.token, src.id), -25000);
});

test('Riwayat: terbaru dulu, filter tipe/sumber/kategori/periode, pencarian catatan, paginasi', async () => {
  const U = await createUser('trxList');
  const s1 = await createSource(U.token, 'S1', 10000000);
  const s2 = await createSource(U.token, 'S2', 10000000);
  const g = await findCategory(U.userId, 'Gaji', 'INCOME');
  const m = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const t = await findCategory(U.userId, 'Transportasi', 'EXPENSE');
  const post = (b) => call('POST', '/transactions', b, U.token);

  await post({ type: 'INCOME', amount: 5000000, sourceId: s1.id, categoryId: g.id, trxDate: '2026-11-30', note: 'Gaji November' });
  await post({ type: 'EXPENSE', amount: 25000, sourceId: s1.id, categoryId: m.id, trxDate: '2026-12-01', note: 'Nasi goreng' });
  await post({ type: 'EXPENSE', amount: 15000, sourceId: s2.id, categoryId: t.id, trxDate: '2026-12-05', note: 'Ojek online' });
  await post({ type: 'EXPENSE', amount: 30000, sourceId: s2.id, categoryId: m.id, trxDate: '2026-12-10', note: 'Diskon 50% promo_makan' });
  await post({ type: 'INCOME', amount: 100000, sourceId: s2.id, categoryId: g.id, trxDate: '2026-12-15', note: 'Bonus' });

  const all = await call('GET', '/transactions', undefined, U.token);
  assert.strictEqual(all.status, 200);
  assert.strictEqual(all.body.pagination.totalItems, 5);
  assert.deepStrictEqual(all.body.data.map((x) => x.trxDate), ['2026-12-15', '2026-12-10', '2026-12-05', '2026-12-01', '2026-11-30']);
  assert.deepStrictEqual(all.body.pagination, { page: 1, limit: 20, totalItems: 5, totalPages: 1 });

  const byType = await call('GET', '/transactions?type=EXPENSE', undefined, U.token);
  assert.strictEqual(byType.body.pagination.totalItems, 3);
  const bySource = await call('GET', `/transactions?sourceId=${s2.id}`, undefined, U.token);
  assert.strictEqual(bySource.body.pagination.totalItems, 3);
  const byCat = await call('GET', `/transactions?categoryId=${m.id}`, undefined, U.token);
  assert.strictEqual(byCat.body.pagination.totalItems, 2);
  const byDate = await call('GET', '/transactions?from=2026-12-01&to=2026-12-10', undefined, U.token);
  assert.deepStrictEqual(byDate.body.data.map((x) => x.trxDate), ['2026-12-10', '2026-12-05', '2026-12-01']);
  const combo = await call('GET', `/transactions?type=EXPENSE&sourceId=${s2.id}&from=2026-12-06`, undefined, U.token);
  assert.strictEqual(combo.body.pagination.totalItems, 1);

  const search = await call('GET', '/transactions?search=OJEK', undefined, U.token);
  assert.strictEqual(search.body.pagination.totalItems, 1);
  assert.strictEqual(search.body.data[0].note, 'Ojek online');
  // karakter wildcard dicari secara literal
  assert.strictEqual((await call('GET', '/transactions?search=%25', undefined, U.token)).body.pagination.totalItems, 1);
  assert.strictEqual((await call('GET', '/transactions?search=_', undefined, U.token)).body.pagination.totalItems, 1);

  const p1 = await call('GET', '/transactions?page=1&limit=2', undefined, U.token);
  assert.deepStrictEqual(p1.body.pagination, { page: 1, limit: 2, totalItems: 5, totalPages: 3 });
  assert.strictEqual(p1.body.data.length, 2);
  const p3 = await call('GET', '/transactions?page=3&limit=2', undefined, U.token);
  assert.strictEqual(p3.body.data.length, 1);
  const p4 = await call('GET', '/transactions?page=4&limit=2', undefined, U.token);
  assert.strictEqual(p4.body.data.length, 0);

  // parameter kosong diabaikan, parameter tidak valid ditolak
  assert.strictEqual((await call('GET', '/transactions?type=&search=', undefined, U.token)).body.pagination.totalItems, 5);
  for (const q of ['page=0', 'limit=101', 'limit=abc', 'type=X', 'from=2026-13-01', 'sourceId=abc', 'from=2026-12-10&to=2026-12-01']) {
    assert.strictEqual((await call('GET', `/transactions?${q}`, undefined, U.token)).status, 400, q);
  }
});

test('Isolasi: pengguna B tidak melihat/mengubah/menghapus transaksi pengguna A', async () => {
  const mine = await call('POST', '/transactions', income({ amount: 1000, note: 'rahasia-A' }), A.token);
  const id = mine.body.data.id;

  const list = await call('GET', '/transactions?search=rahasia-A', undefined, B.token);
  assert.strictEqual(list.body.pagination.totalItems, 0);
  assert.strictEqual((await call('PUT', `/transactions/${id}`, { amount: 2 }, B.token)).status, 404);
  assert.strictEqual((await call('DELETE', `/transactions/${id}`, undefined, B.token)).status, 404);
  assert.strictEqual((await call('GET', `/transactions?search=rahasia-A`, undefined, A.token)).body.pagination.totalItems, 1);
});

test('Ubah transaksi: nominal/kategori/catatan berubah, saldo dihitung ulang, bisa hapus catatan', async () => {
  const U = await createUser('trxUpd');
  const s1 = await createSource(U.token, 'S1', 100000);
  const s2 = await createSource(U.token, 'S2', 0);
  const g = await findCategory(U.userId, 'Gaji', 'INCOME');
  const m = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const t = await findCategory(U.userId, 'Transportasi', 'EXPENSE');
  const created = await call('POST', '/transactions', { type: 'EXPENSE', amount: 20000, sourceId: s1.id, categoryId: m.id, trxDate: '2026-12-01', note: 'awal' }, U.token);
  const id = created.body.data.id;
  assert.strictEqual(await balanceOf(U.token, s1.id), 80000);

  const upd = await call('PUT', `/transactions/${id}`, { amount: 30000, categoryId: t.id, note: null }, U.token);
  assert.strictEqual(upd.status, 200);
  assert.strictEqual(upd.body.data.amount, 30000);
  assert.strictEqual(upd.body.data.category.name, 'Transportasi');
  assert.strictEqual(upd.body.data.note, null);
  assert.strictEqual(upd.body.data.trxDate, '2026-12-01'); // field yang tidak dikirim tetap
  assert.ok('budgetAlert' in upd.body);
  assert.strictEqual(await balanceOf(U.token, s1.id), 70000);

  // pindah sumber uang: saldo kedua sumber dihitung ulang
  const move = await call('PUT', `/transactions/${id}`, { sourceId: s2.id, confirmOverdraft: true }, U.token);
  assert.strictEqual(move.status, 200);
  assert.strictEqual(await balanceOf(U.token, s1.id), 100000);
  assert.strictEqual(await balanceOf(U.token, s2.id), -30000);

  // ubah menjadi pemasukan: kategori harus ikut sesuai tipe
  const badType = await call('PUT', `/transactions/${id}`, { type: 'INCOME' }, U.token);
  assert.strictEqual(badType.status, 400);
  assert.strictEqual(badType.body.code, 'CATEGORY_TYPE_MISMATCH');
  const toIncome = await call('PUT', `/transactions/${id}`, { type: 'INCOME', categoryId: g.id }, U.token);
  assert.strictEqual(toIncome.status, 200);
  assert.strictEqual(await balanceOf(U.token, s2.id), 30000);

  assert.strictEqual((await call('PUT', `/transactions/${id}`, {}, U.token)).status, 400);
  assert.strictEqual((await call('PUT', `/transactions/${id}`, { amount: -1 }, U.token)).status, 400);
  assert.strictEqual((await call('PUT', '/transactions/00000000-0000-4000-8000-000000000000', { amount: 1 }, U.token)).status, 404);
});

test('Ubah transaksi: cek overdraft memperhitungkan nominal lama; ubah catatan saja tidak memicu 409', async () => {
  const U = await createUser('trxUpd2');
  const src = await createSource(U.token, 'Kas', 100000);
  const m = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const first = await call('POST', '/transactions', { type: 'EXPENSE', amount: 80000, sourceId: src.id, categoryId: m.id, trxDate: '2026-12-01' }, U.token);
  const id = first.body.data.id;

  // naik ke 100.000 = tepat saldo tersedia (nominal lama tidak dihitung dua kali)
  assert.strictEqual((await call('PUT', `/transactions/${id}`, { amount: 100000 }, U.token)).status, 200);
  const over = await call('PUT', `/transactions/${id}`, { amount: 100001 }, U.token);
  assert.strictEqual(over.status, 409);
  assert.strictEqual(over.body.code, 'INSUFFICIENT_BALANCE');
  assert.strictEqual(over.body.details.currentBalance, 100000);
  assert.strictEqual((await call('PUT', `/transactions/${id}`, { amount: 100001, confirmOverdraft: true }, U.token)).status, 200);

  // transaksi yang sudah overdraft: edit catatan saja tidak perlu konfirmasi lagi
  const note = await call('PUT', `/transactions/${id}`, { note: 'revisi catatan' }, U.token);
  assert.strictEqual(note.status, 200);
  assert.strictEqual(note.body.data.note, 'revisi catatan');
});

test('Hapus transaksi: 200, saldo kembali, lalu 404', async () => {
  const U = await createUser('trxDel');
  const src = await createSource(U.token, 'Kas', 100000);
  const m = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const created = await call('POST', '/transactions', { type: 'EXPENSE', amount: 40000, sourceId: src.id, categoryId: m.id, trxDate: '2026-12-01' }, U.token);
  assert.strictEqual(await balanceOf(U.token, src.id), 60000);

  const del = await call('DELETE', `/transactions/${created.body.data.id}`, undefined, U.token);
  assert.strictEqual(del.status, 200);
  assert.ok('budgetAlert' in del.body);
  assert.strictEqual(del.body.budgetAlert, null);
  assert.strictEqual(await balanceOf(U.token, src.id), 100000);
  assert.strictEqual((await call('DELETE', `/transactions/${created.body.data.id}`, undefined, U.token)).status, 404);
  assert.strictEqual((await call('DELETE', '/transactions/bukan-uuid', undefined, U.token)).status, 404);
});

test('budgetAlert: NEAR_LIMIT, EXCEEDED, dievaluasi ulang saat ubah/hapus, tidak menghalangi simpan (REQ-BDG-5..7)', async () => {
  const U = await createUser('trxBdg');
  const src = await createSource(U.token, 'Kas', 5000000);
  const m = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');
  const t = await findCategory(U.userId, 'Transportasi', 'EXPENSE');
  const g = await findCategory(U.userId, 'Gaji', 'INCOME');
  await Budget.create({ userId: U.userId, categoryId: m.id, limitAmount: 1000000, periodMonth: '2026-12-01', alertThreshold: 80 });
  const post = (amount, extra = {}) =>
    call('POST', '/transactions', { type: 'EXPENSE', amount, sourceId: src.id, categoryId: m.id, trxDate: '2026-12-10', ...extra }, U.token);

  const safe = await post(500000);
  assert.strictEqual(safe.status, 201);
  assert.strictEqual(safe.body.budgetAlert, null); // 50% < 80%

  const near = await post(340000); // total 840.000 = 84%
  assert.strictEqual(near.status, 201);
  assert.strictEqual(near.body.budgetAlert.status, 'NEAR_LIMIT');
  assert.strictEqual(near.body.budgetAlert.usedPercent, 84);
  assert.strictEqual(near.body.budgetAlert.limitAmount, 1000000);
  assert.strictEqual(near.body.budgetAlert.usedAmount, 840000);
  assert.strictEqual(near.body.budgetAlert.categoryId, m.id);

  const exceeded = await post(200000); // total 1.040.000 > limit, tetap tersimpan
  assert.strictEqual(exceeded.status, 201);
  assert.strictEqual(exceeded.body.budgetAlert.status, 'EXCEEDED');
  assert.strictEqual(exceeded.body.budgetAlert.usedAmount, 1040000);

  // ubah nominal -> evaluasi ulang
  const edited = await call('PUT', `/transactions/${exceeded.body.data.id}`, { amount: 100000 }, U.token);
  assert.strictEqual(edited.body.budgetAlert.status, 'NEAR_LIMIT');
  assert.strictEqual(edited.body.budgetAlert.usedAmount, 940000);

  // hapus -> evaluasi ulang
  const deleted = await call('DELETE', `/transactions/${near.body.data.id}`, undefined, U.token);
  assert.strictEqual(deleted.status, 200);
  assert.strictEqual(deleted.body.budgetAlert, null); // tinggal 600.000 = 60%

  // tepat 80% = NEAR_LIMIT; tepat 100% masih NEAR_LIMIT (bukan EXCEEDED)
  const exact80 = await post(200000); // 800.000
  assert.strictEqual(exact80.body.budgetAlert.status, 'NEAR_LIMIT');
  const exact100 = await post(200000); // 1.000.000
  assert.strictEqual(exact100.body.budgetAlert.status, 'NEAR_LIMIT');
  assert.strictEqual(exact100.body.budgetAlert.usedPercent, 100);

  // kategori lain, bulan lain, dan pemasukan tidak terpengaruh
  const otherCat = await call('POST', '/transactions', { type: 'EXPENSE', amount: 900000, sourceId: src.id, categoryId: t.id, trxDate: '2026-12-10' }, U.token);
  assert.strictEqual(otherCat.body.budgetAlert, null);
  const otherMonth = await post(900000, { trxDate: '2027-01-05' });
  assert.strictEqual(otherMonth.body.budgetAlert, null);
  const inc = await call('POST', '/transactions', { type: 'INCOME', amount: 9000000, sourceId: src.id, categoryId: g.id, trxDate: '2026-12-10' }, U.token);
  assert.strictEqual(inc.body.budgetAlert, null);

  // pengeluaran dari sumber uang lain tetap dihitung (REQ-BDG-3: seluruh sumber uang)
  const src2 = await createSource(U.token, 'Kas 2', 5000000);
  const cross = await post(1, { sourceId: src2.id });
  assert.strictEqual(cross.body.budgetAlert.status, 'EXCEEDED');
});

test('Transaksi biaya admin transfer dilindungi: tidak bisa diubah/dihapus lewat /transactions', async () => {
  const U = await createUser('trxFee');
  const s1 = await createSource(U.token, 'Asal', 100000);
  const s2 = await createSource(U.token, 'Tujuan', 0);
  const fee = await findCategory(U.userId, 'Biaya Admin', 'EXPENSE');
  const transfer = await Transfer.create({ userId: U.userId, fromSourceId: s1.id, toSourceId: s2.id, amount: 10000, adminFee: 2500, transferDate: '2026-12-01' });
  const feeTrx = await Transaction.create({ userId: U.userId, sourceId: s1.id, categoryId: fee.id, transferId: transfer.id, type: 'EXPENSE', amount: 2500, trxDate: '2026-12-01' });

  const put = await call('PUT', `/transactions/${feeTrx.id}`, { amount: 1 }, U.token);
  assert.strictEqual(put.status, 409);
  assert.strictEqual(put.body.code, 'TRANSFER_FEE_TRANSACTION');
  assert.strictEqual((await call('DELETE', `/transactions/${feeTrx.id}`, undefined, U.token)).status, 409);

  // tetap tampil di riwayat dan ikut memengaruhi saldo sumber asal
  const list = await call('GET', '/transactions', undefined, U.token);
  assert.strictEqual(list.body.data[0].transferId, transfer.id);
  assert.strictEqual(await balanceOf(U.token, s1.id), 100000 - 10000 - 2500);
});
