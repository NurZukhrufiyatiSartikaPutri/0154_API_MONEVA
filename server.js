const env = require('./src/config/env');
const app = require('./app');

const server = app.listen(env.port, () => {
  console.log(`MONEVA API berjalan di http://localhost:${env.port}/api/v1 (${env.nodeEnv})`);
});

const shutdown = (signal) => {
  console.log(`\n${signal} diterima, menghentikan server...`);
  server.close(() => process.exit(0));
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
