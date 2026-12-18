const env = require('./src/config/env');
const app = require('./app');
const { sequelize, connectDatabase } = require('./src/config/database');

const start = async () => {
  if (!env.jwt.secret) {
    console.error('JWT_SECRET belum diisi pada file .env');
    process.exit(1);
  }

  try {
    await connectDatabase();
    console.log(`Terhubung ke PostgreSQL (${env.db.name}@${env.db.host}:${env.db.port})`);
  } catch (err) {
    console.error('Gagal terhubung ke PostgreSQL. Periksa pengaturan DB_* pada .env dan pastikan PostgreSQL berjalan.');
    console.error(`Penyebab: ${err.message || err.name}`);
    process.exit(1);
  }

  const server = app.listen(env.port, () => {
    console.log(`MONEVA API berjalan di http://localhost:${env.port}/api/v1 (${env.nodeEnv})`);
  });

  const shutdown = (signal) => {
    console.log(`\n${signal} diterima, menghentikan server...`);
    server.close(async () => {
      await sequelize.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

start();
