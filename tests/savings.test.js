const test = require('node:test');
const assert = require('node:assert');
const { SavingsContribution } = require('../src/models');
const { todayStr, diffDays } = require('../src/utils/date');
const { startServer, call, createUser, createSource, cleanup } = require('./helpers');

let A;
let B;

const addDays = (base, offset) => {
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

test.before(async () => {
  await startServer();
  A = await createUser('savA');
  B = await createUser('savB');
});
test.after(cleanup);

test('Target tabungan: wajib login', async () => {
  assert.strictEqual((await call('GET', '/savings-goals')).status, 401);
  assert.strictEqual((await call('POST', '/savings-goals', {})).status, 401);
});

test('Buat target + initialAmount sebagai setoran pertama + tidak mengubah saldo/laporan', async () => {
  const bank = await createSource(A.token, 'Tabungan Bank', 1000000);
  const future = addDays(todayStr(), 10);

  const created = await call(
    'POST',
    '/savings-goals',
    { name: 'Beli Laptop', targetAmount: 8000000, targetDate: future, initialAmount: 2000000 },
    A.token
  );
  assert.strictEqual(created.status, 201);
  assert.strictEqual(created.body.data.collectedAmount, 2000000);
  assert.strictEqual(created.body.data.remainingAmount, 6000000);
  assert.strictEqual(created.body.data.progressPercent, 25);
  assert.strictEqual(created.body.data.status, 'Berjalan');
  assert.strictEqual(created.body.data.isOverdue, false);
  assert.strictEqual(created.body.data.statusLabel, 'Berjalan');
  assert.strictEqual(created.body.data.daysRemaining, 10);

  // Detail menampilkan setoran awal
  const detail = await call('GET', `/savings-goals/${created.body.data.id}`, undefined, A.token);
  assert.strictEqual(detail.status, 200);
  assert.strictEqual(detail.body.data.contributions.length, 1);
  assert.strictEqual(detail.body.data.contributions[0].amount, 2000000);
  assert.strictEqual(detail.body.data.contributions[0].note, 'Setoran awal');

  // Saldo & laporan tidak berubah sama sekali (REQ-SAV-9)
  const sources = await call('GET', '/sources', undefined, A.token);
  assert.strictEqual(sources.body.data.sources.find((s) => s.id === bank.id).currentBalance, 1000000);
  const report = await call('GET', '/reports/summary', undefined, A.token);
  assert.strictEqual(report.body.data.isEmpty, true);
});

test('Setoran: status Berjalan <-> Tercapai, persentase maks 100%, ubah/hapus setoran & target cascade', async () => {
  const U = await createUser('savFlow');
  const created = await call('POST', '/savings-goals', { name: 'HP Baru', targetAmount: 5000000 }, U.token);
  const id = created.body.data.id;
  assert.strictEqual(created.body.data.collectedAmount, 0);
  assert.strictEqual(created.body.data.daysRemaining, null);

  // Setor melebihi target -> Tercapai, persentase tetap 100%, sisa 0
  const c1 = await call('POST', `/savings-goals/${id}/contributions`, { amount: 6000000, note: 'Bonus' }, U.token);
  assert.strictEqual(c1.status, 201);
  assert.strictEqual(c1.body.data.goal.collectedAmount, 6000000);
  assert.strictEqual(c1.body.data.goal.remainingAmount, 0);
  assert.strictEqual(c1.body.data.goal.progressPercent, 100);
  assert.strictEqual(c1.body.data.goal.status, 'Tercapai');
  assert.strictEqual(c1.body.data.goal.statusLabel, 'Tercapai');
  const cid = c1.body.data.contribution.id;

  // Koreksi setoran ke bawah target -> kembali Berjalan
  const updC = await call('PUT', `/savings-goals/${id}/contributions/${cid}`, { amount: 4000000 }, U.token);
  assert.strictEqual(updC.status, 200);
  assert.strictEqual(updC.body.data.goal.collectedAmount, 4000000);
  assert.strictEqual(updC.body.data.goal.remainingAmount, 1000000);
  assert.strictEqual(updC.body.data.goal.progressPercent, 80);
  assert.strictEqual(updC.body.data.goal.status, 'Berjalan');

  // Target diubah lebih kecil dari setoran terkumpul -> otomatis Tercapai
  const updG = await call('PUT', `/savings-goals/${id}`, { targetAmount: 3000000, name: 'HP Midrange' }, U.token);
  assert.strictEqual(updG.status, 200);
  assert.strictEqual(updG.body.data.name, 'HP Midrange');
  assert.strictEqual(updG.body.data.status, 'Tercapai');
  assert.strictEqual(updG.body.data.progressPercent, 100);

  // Hapus setoran -> kembali Berjalan 0%
  const delC = await call('DELETE', `/savings-goals/${id}/contributions/${cid}`, undefined, U.token);
  assert.strictEqual(delC.status, 200);
  assert.strictEqual(delC.body.data.goal.collectedAmount, 0);
  assert.strictEqual(delC.body.data.goal.status, 'Berjalan');

  // Isolasi user B
  assert.strictEqual((await call('GET', `/savings-goals/${id}`, undefined, B.token)).status, 404);
  assert.strictEqual((await call('POST', `/savings-goals/${id}/contributions`, { amount: 1000 }, B.token)).status, 404);
  assert.strictEqual((await call('DELETE', `/savings-goals/${id}`, undefined, B.token)).status, 404);

  // Cascade delete: tambah setoran lalu hapus target
  await call('POST', `/savings-goals/${id}/contributions`, { amount: 100000 }, U.token);
  assert.strictEqual(await SavingsContribution.count({ where: { goalId: id } }), 1);
  assert.strictEqual((await call('DELETE', `/savings-goals/${id}`, undefined, U.token)).status, 200);
  assert.strictEqual(await SavingsContribution.count({ where: { goalId: id } }), 0);
  assert.strictEqual((await call('GET', `/savings-goals/${id}`, undefined, U.token)).status, 404);
});

test('Target terlambat: lewat target_date namun masih Berjalan -> isOverdue true, statusLabel Terlambat', async () => {
  const past = addDays(todayStr(), -5);
  const res = await call(
    'POST',
    '/savings-goals',
    { name: 'Dana Darurat', targetAmount: 10000000, targetDate: past },
    A.token
  );
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.status, 'Berjalan');
  assert.strictEqual(res.body.data.isOverdue, true);
  assert.strictEqual(res.body.data.statusLabel, 'Terlambat');
  assert.strictEqual(res.body.data.daysRemaining, diffDays(past));

  // Jika sudah tercapai meski lewat tanggal -> statusLabel tetap Tercapai
  await call('POST', `/savings-goals/${res.body.data.id}/contributions`, { amount: 10000000 }, A.token);
  const detail = await call('GET', `/savings-goals/${res.body.data.id}`, undefined, A.token);
  assert.strictEqual(detail.body.data.status, 'Tercapai');
  assert.strictEqual(detail.body.data.isOverdue, false);
  assert.strictEqual(detail.body.data.statusLabel, 'Tercapai');

  // Validasi input
  assert.strictEqual((await call('POST', '/savings-goals', { name: '', targetAmount: 0 }, A.token)).status, 400);
  assert.strictEqual((await call('POST', `/savings-goals/${res.body.data.id}/contributions`, { amount: -10 }, A.token)).status, 400);
});
