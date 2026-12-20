const test = require('node:test');
const assert = require('node:assert');
const { Budget } = require('../src/models');
const { DEFAULT_CATEGORIES } = require('../src/database/defaultCategories');
const { startServer, call, createUser, createSource, findCategory, cleanup } = require('./helpers');

let A;
let B;

test.before(async () => {
  await startServer();
  A = await createUser('catA');
  B = await createUser('catB');
});
test.after(cleanup);

test('Daftar kategori: bawaan tampil, bisa difilter per tipe, tipe salah ditolak', async () => {
  const all = await call('GET', '/categories', undefined, A.token);
  assert.strictEqual(all.status, 200);
  assert.strictEqual(all.body.data.categories.length, DEFAULT_CATEGORIES.length);
  assert.ok(all.body.data.categories.every((c) => c.isDefault === true));

  const income = await call('GET', '/categories?type=INCOME', undefined, A.token);
  assert.ok(income.body.data.categories.length > 0);
  assert.ok(income.body.data.categories.every((c) => c.type === 'INCOME'));

  const expense = await call('GET', '/categories?type=EXPENSE', undefined, A.token);
  assert.ok(expense.body.data.categories.every((c) => c.type === 'EXPENSE'));
  assert.strictEqual(
    income.body.data.categories.length + expense.body.data.categories.length,
    DEFAULT_CATEGORIES.length
  );

  assert.strictEqual((await call('GET', '/categories?type=LAIN', undefined, A.token)).status, 400);
  assert.strictEqual((await call('GET', '/categories')).status, 401);
});

test('Tambah kategori: 201; duplikat pada tipe sama 409; nama sama beda tipe diperbolehkan', async () => {
  const ok = await call('POST', '/categories', { name: 'Kopi', type: 'EXPENSE' }, A.token);
  assert.strictEqual(ok.status, 201);
  assert.strictEqual(ok.body.data.isDefault, false);

  const dup = await call('POST', '/categories', { name: 'kopi', type: 'EXPENSE' }, A.token);
  assert.strictEqual(dup.status, 409);
  assert.strictEqual(dup.body.code, 'CATEGORY_NAME_EXISTS');

  // "Lainnya" sudah ada pada kedua tipe bawaan, jadi duplikat pada tipe yang sama ditolak
  assert.strictEqual((await call('POST', '/categories', { name: 'Lainnya', type: 'INCOME' }, A.token)).status, 409);
  // nama yang sama pada tipe berbeda boleh
  assert.strictEqual((await call('POST', '/categories', { name: 'Kopi', type: 'INCOME' }, A.token)).status, 201);

  const bad = await call('POST', '/categories', { name: '', type: 'X' }, A.token);
  assert.strictEqual(bad.status, 400);
  assert.deepStrictEqual(bad.body.errors.map((e) => e.field).sort(), ['name', 'type']);
});

test('Ubah kategori: nama berubah, duplikat 409, milik orang lain 404', async () => {
  const created = await call('POST', '/categories', { name: 'Ngopi', type: 'EXPENSE' }, A.token);
  const id = created.body.data.id;

  const ok = await call('PUT', `/categories/${id}`, { name: 'Nongkrong' }, A.token);
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.body.data.name, 'Nongkrong');

  assert.strictEqual((await call('PUT', `/categories/${id}`, { name: 'Transportasi' }, A.token)).status, 409);
  assert.strictEqual((await call('PUT', `/categories/${id}`, { name: '' }, A.token)).status, 400);
  assert.strictEqual((await call('PUT', `/categories/${id}`, { name: 'Curian' }, B.token)).status, 404);
});

test('Hapus kategori: belum dipakai terhapus; masih dipakai ditolak 409 (REQ-CAT-4)', async () => {
  const U = await createUser('catDel');
  const src = await createSource(U.token, 'Kas', 100000);
  const unused = (await call('POST', '/categories', { name: 'Sementara', type: 'EXPENSE' }, U.token)).body.data;
  const used = (await call('POST', '/categories', { name: 'Dipakai', type: 'EXPENSE' }, U.token)).body.data;
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 1000, sourceId: src.id, categoryId: used.id, trxDate: '2026-12-01' }, U.token);
  await Budget.create({ userId: U.userId, categoryId: used.id, limitAmount: 50000, periodMonth: '2026-12-01' });

  assert.strictEqual((await call('DELETE', `/categories/${unused.id}`, undefined, U.token)).status, 200);
  assert.strictEqual((await call('DELETE', `/categories/${unused.id}`, undefined, U.token)).status, 404);

  const blocked = await call('DELETE', `/categories/${used.id}`, undefined, U.token);
  assert.strictEqual(blocked.status, 409);
  assert.strictEqual(blocked.body.code, 'CATEGORY_IN_USE');
  assert.deepStrictEqual(blocked.body.details, { transactionCount: 1, budgetCount: 1 });

  assert.strictEqual((await call('DELETE', `/categories/${used.id}`, undefined, B.token)).status, 404);
});

test('Hapus kategori + pindah (moveToCategoryId): transaksi & anggaran dipindahkan', async () => {
  const U = await createUser('catMove');
  const src = await createSource(U.token, 'Kas', 100000);
  const from = (await call('POST', '/categories', { name: 'Lama', type: 'EXPENSE' }, U.token)).body.data;
  const to = (await call('POST', '/categories', { name: 'Baru', type: 'EXPENSE' }, U.token)).body.data;
  const income = await findCategory(U.userId, 'Gaji', 'INCOME');

  await call('POST', '/transactions', { type: 'EXPENSE', amount: 1000, sourceId: src.id, categoryId: from.id, trxDate: '2026-12-01' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 2000, sourceId: src.id, categoryId: from.id, trxDate: '2026-12-02' }, U.token);
  await Budget.create({ userId: U.userId, categoryId: from.id, limitAmount: 50000, periodMonth: '2026-12-01' });

  // tipe tujuan berbeda -> 400; tujuan = dirinya sendiri -> 400; tujuan tidak ada -> 404
  const wrongType = await call('DELETE', `/categories/${from.id}?moveToCategoryId=${income.id}`, undefined, U.token);
  assert.strictEqual(wrongType.status, 400);
  assert.strictEqual(wrongType.body.code, 'CATEGORY_TYPE_MISMATCH');
  assert.strictEqual((await call('DELETE', `/categories/${from.id}?moveToCategoryId=${from.id}`, undefined, U.token)).status, 400);
  assert.strictEqual((await call('DELETE', `/categories/${from.id}?moveToCategoryId=00000000-0000-4000-8000-000000000000`, undefined, U.token)).status, 404);

  // kategori tujuan milik pengguna lain dianggap tidak ada
  const bCat = (await call('POST', '/categories', { name: 'Milik B', type: 'EXPENSE' }, B.token)).body.data;
  assert.strictEqual((await call('DELETE', `/categories/${from.id}?moveToCategoryId=${bCat.id}`, undefined, U.token)).status, 404);

  const ok = await call('DELETE', `/categories/${from.id}?moveToCategoryId=${to.id}`, undefined, U.token);
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.body.data.movedTransactions, 2);
  assert.strictEqual(ok.body.data.movedBudgets, 1);

  const list = await call('GET', `/transactions?categoryId=${to.id}`, undefined, U.token);
  assert.strictEqual(list.body.pagination.totalItems, 2);
  const cats = await call('GET', '/categories?type=EXPENSE', undefined, U.token);
  assert.ok(!cats.body.data.categories.some((c) => c.id === from.id));
});

test('Hapus kategori + pindah: via body JSON juga didukung; bentrok anggaran bulan sama 409 tanpa mengubah data', async () => {
  const U = await createUser('catMove2');
  const src = await createSource(U.token, 'Kas', 100000);
  const from = (await call('POST', '/categories', { name: 'Asal', type: 'EXPENSE' }, U.token)).body.data;
  const to = (await call('POST', '/categories', { name: 'Tujuan', type: 'EXPENSE' }, U.token)).body.data;
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 1000, sourceId: src.id, categoryId: from.id, trxDate: '2026-12-01' }, U.token);
  await Budget.create({ userId: U.userId, categoryId: from.id, limitAmount: 50000, periodMonth: '2026-12-01' });
  await Budget.create({ userId: U.userId, categoryId: to.id, limitAmount: 70000, periodMonth: '2026-12-01' });

  const conflict = await call('DELETE', `/categories/${from.id}`, { moveToCategoryId: to.id }, U.token);
  assert.strictEqual(conflict.status, 409);
  assert.strictEqual(conflict.body.code, 'BUDGET_CONFLICT');
  // transaksi tetap di kategori asal karena operasi dibatalkan seluruhnya (atomik)
  const still = await call('GET', `/transactions?categoryId=${from.id}`, undefined, U.token);
  assert.strictEqual(still.body.pagination.totalItems, 1);

  await Budget.destroy({ where: { userId: U.userId, categoryId: to.id } });
  const ok = await call('DELETE', `/categories/${from.id}`, { moveToCategoryId: to.id }, U.token);
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.body.data.movedTransactions, 1);
});
