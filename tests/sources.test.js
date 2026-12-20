const test = require('node:test');
const assert = require('node:assert');
const { Transfer } = require('../src/models');
const { startServer, call, createUser, createSource, findCategory, cleanup } = require('./helpers');

let A;
let B;

test.before(async () => {
  await startServer();
  A = await createUser('srcA');
  B = await createUser('srcB');
});
test.after(cleanup);

test('Sumber uang: wajib login (401 tanpa token)', async () => {
  assert.strictEqual((await call('GET', '/sources')).status, 401);
  assert.strictEqual((await call('POST', '/sources', {})).status, 401);
});

test('Tambah sumber uang: 201 + saldo awal tampil sebagai saldo terkini', async () => {
  const res = await call('POST', '/sources', { name: 'BCA', type: 'BANK', initialBalance: 1500000 }, A.token);
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.name, 'BCA');
  assert.strictEqual(res.body.data.type, 'BANK');
  assert.strictEqual(res.body.data.initialBalance, 1500000);
  assert.strictEqual(res.body.data.currentBalance, 1500000);
  assert.strictEqual(res.body.data.isActive, true);

  // saldo awal boleh 0 dan bawaannya 0
  const zero = await call('POST', '/sources', { name: 'Dompet', type: 'CASH' }, A.token);
  assert.strictEqual(zero.status, 201);
  assert.strictEqual(zero.body.data.initialBalance, 0);
});

test('Tambah sumber uang: validasi nama kosong, jenis salah, saldo negatif/non-numerik', async () => {
  const res = await call('POST', '/sources', { name: '  ', type: 'KARTU', initialBalance: -5 }, A.token);
  assert.strictEqual(res.status, 400);
  assert.deepStrictEqual(res.body.errors.map((e) => e.field).sort(), ['initialBalance', 'name', 'type']);

  const str = await call('POST', '/sources', { name: 'X', type: 'CASH', initialBalance: 'seratus' }, A.token);
  assert.strictEqual(str.status, 400);
  assert.strictEqual(str.body.errors[0].field, 'initialBalance');

  const dec = await call('POST', '/sources', { name: 'X', type: 'CASH', initialBalance: 10.555 }, A.token);
  assert.strictEqual(dec.status, 400);
});

test('Tambah sumber uang: nama duplikat (tanpa membedakan huruf) ditolak 409, pengguna lain boleh sama', async () => {
  const dup = await call('POST', '/sources', { name: 'bca', type: 'EWALLET' }, A.token);
  assert.strictEqual(dup.status, 409);
  assert.strictEqual(dup.body.code, 'SOURCE_NAME_EXISTS');
  assert.strictEqual(dup.body.errors[0].field, 'name');

  const other = await call('POST', '/sources', { name: 'BCA', type: 'BANK' }, B.token);
  assert.strictEqual(other.status, 201);
});

test('Daftar sumber uang: saldo dinamis (transaksi + transfer) dan total gabungan', async () => {
  const U = await createUser('srcBal');
  const bank = await createSource(U.token, 'Bank', 1000000);
  const wallet = await createSource(U.token, 'Dompet Digital', 200000, 'EWALLET');
  const gaji = await findCategory(U.userId, 'Gaji', 'INCOME');
  const makan = await findCategory(U.userId, 'Makanan & Minuman', 'EXPENSE');

  await call('POST', '/transactions', { type: 'INCOME', amount: 500000, sourceId: bank.id, categoryId: gaji.id, trxDate: '2026-12-01' }, U.token);
  await call('POST', '/transactions', { type: 'EXPENSE', amount: 150000, sourceId: bank.id, categoryId: makan.id, trxDate: '2026-12-02' }, U.token);
  // transfer 300rb bank -> dompet (dicatat langsung ke tabel; endpoint transfer menyusul Hari 4)
  await Transfer.create({ userId: U.userId, fromSourceId: bank.id, toSourceId: wallet.id, amount: 300000, adminFee: 0, transferDate: '2026-12-03' });

  const res = await call('GET', '/sources', undefined, U.token);
  assert.strictEqual(res.status, 200);
  const byName = Object.fromEntries(res.body.data.sources.map((s) => [s.name, s.currentBalance]));
  assert.strictEqual(byName['Bank'], 1000000 + 500000 - 150000 - 300000); // 1.050.000
  assert.strictEqual(byName['Dompet Digital'], 200000 + 300000); // 500.000
  assert.strictEqual(res.body.data.totalBalance, 1550000);
});

test('Ubah sumber uang: nama/jenis, duplikat 409, tanpa data 400, milik orang lain 404', async () => {
  const created = await call('POST', '/sources', { name: 'Tabungan', type: 'BANK', initialBalance: 100 }, A.token);
  const id = created.body.data.id;

  const ok = await call('PUT', `/sources/${id}`, { name: 'Tabungan Utama', type: 'EWALLET' }, A.token);
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.body.data.name, 'Tabungan Utama');
  assert.strictEqual(ok.body.data.type, 'EWALLET');

  const dup = await call('PUT', `/sources/${id}`, { name: 'BCA' }, A.token);
  assert.strictEqual(dup.status, 409);

  // mengubah huruf besar/kecil pada namanya sendiri diperbolehkan
  const self = await call('PUT', `/sources/${id}`, { name: 'tabungan utama' }, A.token);
  assert.strictEqual(self.status, 200);

  assert.strictEqual((await call('PUT', `/sources/${id}`, {}, A.token)).status, 400);
  assert.strictEqual((await call('PUT', `/sources/${id}`, { name: 'Curian' }, B.token)).status, 404);
  assert.strictEqual((await call('PUT', '/sources/bukan-uuid', { name: 'X' }, A.token)).status, 404);
});

test('Hapus sumber uang: belum dipakai dihapus permanen, sudah dipakai diarsipkan (REQ-SRC-6)', async () => {
  const U = await createUser('srcDel');
  const unused = await createSource(U.token, 'Tidak Dipakai', 0);
  const used = await createSource(U.token, 'Sudah Dipakai', 50000);
  const other = await createSource(U.token, 'Lainnya', 0);
  const gaji = await findCategory(U.userId, 'Gaji', 'INCOME');
  await call('POST', '/transactions', { type: 'INCOME', amount: 1000, sourceId: used.id, categoryId: gaji.id, trxDate: '2026-12-01' }, U.token);

  const del = await call('DELETE', `/sources/${unused.id}`, undefined, U.token);
  assert.strictEqual(del.status, 200);
  assert.strictEqual(del.body.data.action, 'DELETED');

  const arch = await call('DELETE', `/sources/${used.id}`, undefined, U.token);
  assert.strictEqual(arch.status, 200);
  assert.strictEqual(arch.body.data.action, 'ARCHIVED');

  // sumber yang hanya dipakai di transfer juga diarsipkan, bukan dihapus
  await Transfer.create({ userId: U.userId, fromSourceId: other.id, toSourceId: used.id, amount: 10, adminFee: 0, transferDate: '2026-12-02' });
  const arch2 = await call('DELETE', `/sources/${other.id}`, undefined, U.token);
  assert.strictEqual(arch2.body.data.action, 'ARCHIVED');

  // daftar bawaan hanya menampilkan sumber aktif; includeInactive menampilkan arsip
  const active = await call('GET', '/sources', undefined, U.token);
  assert.strictEqual(active.body.data.sources.length, 0);
  const all = await call('GET', '/sources?includeInactive=true', undefined, U.token);
  assert.strictEqual(all.body.data.sources.length, 2);
  assert.ok(all.body.data.sources.every((s) => s.isActive === false));
  assert.strictEqual(all.body.data.totalBalance, 0); // arsip tidak masuk total saldo

  assert.strictEqual((await call('DELETE', `/sources/${unused.id}`, undefined, U.token)).status, 404);
  assert.strictEqual((await call('DELETE', `/sources/${used.id}`, undefined, B.token)).status, 404);

  // sumber arsip tidak bisa dipakai transaksi baru
  const blocked = await call('POST', '/transactions', { type: 'INCOME', amount: 1000, sourceId: used.id, categoryId: gaji.id, trxDate: '2026-12-05' }, U.token);
  assert.strictEqual(blocked.status, 409);
  assert.strictEqual(blocked.body.code, 'SOURCE_INACTIVE');

  // bisa diaktifkan kembali
  const re = await call('PUT', `/sources/${used.id}`, { isActive: true }, U.token);
  assert.strictEqual(re.status, 200);
  assert.strictEqual(re.body.data.isActive, true);
});

test('Isolasi data: pengguna B tidak melihat sumber uang pengguna A', async () => {
  const res = await call('GET', '/sources', undefined, B.token);
  assert.strictEqual(res.status, 200);
  assert.ok(res.body.data.sources.every((s) => s.name === 'BCA'));
  assert.strictEqual(res.body.data.sources.length, 1);
});
