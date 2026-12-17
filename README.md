# 0154_API_MONEVA

REST API untuk **MONEVA (Money Evaluation & Virtual Account Manager) v1.0** — aplikasi Android pengelola keuangan pribadi dari berbagai sumber uang (rekening bank, e-wallet, dan uang tunai). Repositori ini adalah sisi **backend** (REST API + database) dari proyek Tugas Akhir mata kuliah Pemrograman Aplikasi Mobile, Program Studi Teknologi Informasi, Universitas Muhammadiyah Yogyakarta.

- **Penulis:** Nur Zukhrufiyati Sartika Putri
- **Dokumen acuan:** SRS MONEVA v0.6 (SRS-MONEVA-v0.6, 5 Desember 2026)
- **Repositori mobile:** `0154_MONEVA` (Kotlin + Jetpack Compose)

> MONEVA hanyalah alat pencatat dan pemantau. Aplikasi tidak memindahkan, menerima, atau menyimpan uang sungguhan.

## Teknologi

| Komponen | Pilihan |
|---|---|
| Runtime | Node.js (>= 18) |
| Framework | Express.js |
| Database | PostgreSQL (lokal) |
| ORM | Sequelize (+ `pg`, `pg-hstore`) |
| Autentikasi | JWT (`jsonwebtoken`) + `bcrypt` |
| Validasi input | Zod |
| Lainnya | `dotenv`, `cors`, `nodemon` (dev) |

## Arsitektur & Struktur Folder

Alur modular: `routes` → `controllers` → `services` → `models`, dilengkapi `middlewares` dan `validators`. Base URL: `/api/v1`, format JSON, header `Authorization: Bearer <token>`.

```
backend/
├── app.js                  # Konfigurasi Express (middleware, routes, error handler)
├── server.js               # Entry point: menjalankan server
├── package.json
├── .env.example            # Contoh konfigurasi environment
├── src/
│   ├── config/             # Konfigurasi (env, database pada Hari 2)
│   ├── routes/             # Definisi endpoint
│   ├── controllers/        # Handler request/response
│   ├── services/           # Logika bisnis
│   ├── models/             # Model Sequelize
│   ├── middlewares/        # Error handler, auth (JWT), dll.
│   └── validators/         # Skema validasi input
└── tests/                  # Uji otomatis (node:test)
```

## Cara Menjalankan

Prasyarat: Node.js >= 18, npm, dan PostgreSQL lokal (dipakai mulai tahap database).

```bash
# 1. Masuk ke folder backend
cd backend

# 2. Pasang dependencies
npm install

# 3. Salin konfigurasi environment lalu sesuaikan nilainya
copy .env.example .env        # Windows (PowerShell/CMD)
# cp .env.example .env        # Linux/macOS

# 4. Jalankan server
npm run dev                   # mode pengembangan (nodemon)
# npm start                   # mode biasa

# 5. Jalankan uji otomatis
npm test
```

Server berjalan di `http://localhost:3000` (ubah lewat variabel `PORT` pada `.env`).

### Healthcheck

```
GET http://localhost:3000/api/v1/health
```

Respons `200 OK`:

```json
{
  "success": true,
  "message": "MONEVA API berjalan dengan baik",
  "data": {
    "status": "OK",
    "service": "MONEVA API",
    "version": "1.0.0",
    "timestamp": "2026-12-17T03:18:14.567Z",
    "uptimeSeconds": 3
  }
}
```

### Variabel Environment

| Variabel | Keterangan | Bawaan |
|---|---|---|
| `NODE_ENV` | Mode aplikasi | `development` |
| `PORT` | Port server | `3000` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Koneksi PostgreSQL (dipakai mulai Hari 2) | `localhost`, `5432`, `moneva_db`, `postgres`, - |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Secret dan masa berlaku token | -, `7d` |
| `BCRYPT_SALT_ROUNDS` | Cost factor bcrypt | `10` |

> File `.env` tidak ikut di-commit. Gunakan `.env.example` sebagai acuan.

## Log Pertemuan 9–13

| Pertemuan | Tanggal | Kegiatan / Progres | Status |
|---|---|---|---|
| 9 | Jumat, 13 Nov 2026 | Penentuan topik, ruang lingkup, dan inisiasi konsep MONEVA | Selesai |
| 10 | Jumat, 20 Nov 2026 | Draft awal SRS **v0.1** (22 Nov) dan revisi **v0.2** penambahan fitur Target Tabungan (24 Nov) | Selesai |
| 11 | Jumat, 27 Nov 2026 | Revisi SRS **v0.3** pemindahan diagram ke Appendix A dan swimlane Aktor/Sistem/Database (27 Nov); **v0.4** perapian Use Case Diagram (include/extend) | Selesai |
| 12 | Jumat, 4 Des 2026 | Revisi SRS **v0.5** diagram arsitektur dan Use Case (4 Des); **v0.6** analisis struktur basis data + Relational Analysis Table/RAT (5 Des) | Selesai |
| 13 | Jumat, 11 Des 2026 s.d. 17 Des | Review dan finalisasi SRS v0.6, persiapan environment, dan inisialisasi awal Backend | Berjalan |

### Progres Pertemuan 13 (Backend)

| Tanggal | Progres | Status |
|---|---|---|
| 17 Des 2026 | Inisialisasi proyek Express.js: `package.json`, dependencies, struktur folder modular, `.env`/`.env.example`, `.gitignore`, `app.js`/`server.js`, endpoint `GET /api/v1/health`, handler error terpusat, dan uji otomatis healthcheck | Selesai |

## Rencana Selanjutnya

| Tahap | Rencana | Status |
|---|---|---|
| Pertemuan 14 (18–20 Des) | Konfigurasi Sequelize + PostgreSQL, 8 model tabel, Autentikasi, Sumber Uang, Kategori, Transaksi, Transfer, Anggaran, Laporan, Dashboard, Target Tabungan | Belum dimulai |
| Pertemuan 15 (25 Des) | Evaluasi kelas dan penyempurnaan | Belum dimulai |
| Pertemuan 16 (26 Des) | Pengujian end-to-end, perbaikan akhir, dan finalisasi dokumentasi | Belum dimulai |
