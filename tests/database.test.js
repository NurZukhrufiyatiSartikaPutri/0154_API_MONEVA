const test = require('node:test');
const assert = require('node:assert');
const { sequelize, User, MoneySource, Category, Transfer } = require('../src/models');

const q = (sql, replacements) => sequelize.query(sql, { type: 'SELECT', replacements });

test.after(() => sequelize.close());

test('Koneksi PostgreSQL berhasil', async () => {
  await sequelize.authenticate();
});

test('Delapan tabel utama tersedia', async () => {
  const rows = await q("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
  const names = rows.map((r) => r.tablename);
  [
    'users',
    'money_sources',
    'categories',
    'transactions',
    'transfers',
    'budgets',
    'savings_goals',
    'savings_contributions',
  ].forEach((t) => assert.ok(names.includes(t), `tabel ${t} tidak ditemukan`));
});

test('Primary key UUID dan nominal NUMERIC(15,2), tanpa FLOAT', async () => {
  const pks = await q(
    "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND column_name='id'"
  );
  assert.strictEqual(pks.length, 8);
  pks.forEach((c) => assert.strictEqual(c.data_type, 'uuid'));

  const floats = await q(
    "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND data_type IN ('real','double precision')"
  );
  assert.strictEqual(floats.length, 0);

  const money = await q(
    `SELECT data_type, numeric_precision, numeric_scale FROM information_schema.columns
     WHERE table_schema='public' AND column_name IN ('amount','admin_fee','initial_balance','limit_amount','target_amount')`
  );
  assert.strictEqual(money.length, 7);
  money.forEach((c) => {
    assert.strictEqual(c.data_type, 'numeric');
    assert.strictEqual(c.numeric_precision, 15);
    assert.strictEqual(c.numeric_scale, 2);
  });
});

test('Aturan ON DELETE: RESTRICT, kecuali savings_contributions.goal_id CASCADE', async () => {
  const fks = await q(
    "SELECT conname, confdeltype FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace"
  );
  assert.strictEqual(fks.length, 14);
  fks.forEach((f) => {
    const expected = f.conname === 'savings_contributions_goal_id_fkey' ? 'c' : 'r';
    assert.strictEqual(f.confdeltype, expected, `FK ${f.conname}`);
  });
});

test('CHECK constraint terpasang untuk nominal, transfer, dan anggaran', async () => {
  const rows = await q(
    "SELECT conname FROM pg_constraint WHERE contype = 'c' AND conname LIKE 'chk\\_%'"
  );
  assert.strictEqual(rows.length, 9);
});

test('Transfer dengan sumber asal = tujuan ditolak oleh database', async () => {
  const stamp = Date.now();
  const user = await User.create({
    name: 'Uji Skema',
    email: `skema_${stamp}@moneva.test`,
    passwordHash: 'x',
  });
  const source = await MoneySource.create({ userId: user.id, name: 'Kas Uji', type: 'CASH' });
  try {
    await assert.rejects(
      sequelize.query(
        `INSERT INTO transfers (id, user_id, from_source_id, to_source_id, amount, admin_fee, transfer_date, created_at, updated_at)
         VALUES (gen_random_uuid(), :u, :s, :s, 1000, 0, CURRENT_DATE, now(), now())`,
        { replacements: { u: user.id, s: source.id } }
      ),
      /chk_transfers_source_different/
    );
    // Nama sumber uang duplikat pada pengguna yang sama ditolak
    await assert.rejects(
      MoneySource.create({ userId: user.id, name: 'Kas Uji', type: 'BANK' }),
      (err) => err.name === 'SequelizeUniqueConstraintError'
    );
  } finally {
    await Transfer.destroy({ where: { userId: user.id } });
    await MoneySource.destroy({ where: { userId: user.id } });
    await Category.destroy({ where: { userId: user.id } });
    await User.destroy({ where: { id: user.id } });
  }
});
