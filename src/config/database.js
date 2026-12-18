const { Sequelize } = require('sequelize');
const env = require('./env');

const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: 'postgres',
  logging: false,
  define: {
    underscored: true, // atribut camelCase -> kolom snake_case (user_id, created_at, dst.)
    freezeTableName: true,
  },
  pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
});

// Pastikan koneksi ke PostgreSQL berhasil (dipakai saat server dan script database dijalankan)
const connectDatabase = async () => {
  await sequelize.authenticate();
};

module.exports = { sequelize, connectDatabase };
