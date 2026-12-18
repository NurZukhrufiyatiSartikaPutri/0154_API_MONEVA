/**
 * Membuat (jika belum ada) seluruh tabel MONEVA di PostgreSQL + CHECK constraint.
 * Aman dijalankan berulang: tidak menghapus atau mengubah tabel yang sudah ada.
 *
 * Jalankan: npm run db:sync
 */
const { sequelize } = require('../models');
const { connectDatabase } = require('../config/database');
const { applyCheckConstraints } = require('./constraints');

const run = async () => {
  await connectDatabase();
  console.log('Koneksi PostgreSQL berhasil.');

  await sequelize.sync();
  console.log('Sinkronisasi tabel selesai.');

  const applied = await applyCheckConstraints(sequelize);
  console.log(
    applied.length
      ? `CHECK constraint baru diterapkan: ${applied.length}`
      : 'CHECK constraint sudah lengkap.'
  );

  const tables = await sequelize.query(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    { type: 'SELECT' }
  );
  console.log('Tabel di database:', tables.map((t) => t.tablename).join(', '));
};

run()
  .then(() => sequelize.close())
  .catch(async (err) => {
    console.error('Sinkronisasi database gagal:', err.message);
    await sequelize.close().catch(() => {});
    process.exit(1);
  });
