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
│   ├── config/             # Konfigurasi env dan koneksi Sequelize/PostgreSQL
│   ├── database/           # Script db:sync, CHECK constraint, seeder kategori bawaan
│   ├── routes/             # Definisi endpoint
│   ├── controllers/        # Handler request/response
│   ├── services/           # Logika bisnis
│   ├── models/             # 8 model Sequelize + relasi
│   ├── middlewares/        # Auth (JWT), validasi, error handler
│   ├── utils/              # AppError, asyncHandler, date, money
│   └── validators/         # Skema validasi input (Zod)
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

# 4. Buat tabel di PostgreSQL (database moneva_db harus sudah dibuat, lihat bagian Database)
npm run db:sync

# 5. Jalankan server
npm run dev                   # mode pengembangan (nodemon)
# npm start                   # mode biasa

# 6. Jalankan uji otomatis (membutuhkan PostgreSQL aktif)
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
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Koneksi PostgreSQL | `localhost`, `5432`, `moneva_db`, `postgres`, - |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Secret dan masa berlaku token | -, `7d` |
| `BCRYPT_SALT_ROUNDS` | Cost factor bcrypt | `10` |

> File `.env` tidak ikut di-commit. Gunakan `.env.example` sebagai acuan.

## Database (PostgreSQL)

1. Buat database kosong bernama `moneva_db` (mis. lewat pgAdmin).
2. Isi `DB_*` pada `.env`, lalu jalankan `npm run db:sync`. Script ini membuat 8 tabel dan CHECK constraint, aman dijalankan berulang (tidak menghapus data).

| Tabel | Keterangan | Aturan penting |
|---|---|---|
| `users` | Akun pengguna | `email` UNIQUE, `password_hash` (bcrypt) |
| `money_sources` | Rekening bank, e-wallet, tunai | ENUM `BANK/EWALLET/CASH`, UNIQUE `(user_id, name)` |
| `categories` | Kategori pemasukan/pengeluaran | ENUM `INCOME/EXPENSE`, UNIQUE `(user_id, type, name)` |
| `transactions` | Pemasukan, pengeluaran, biaya admin transfer | `CHECK amount > 0`, `transfer_id` nullable (UNIQUE) |
| `transfers` | Perpindahan dana antar-sumber | `CHECK amount > 0`, `admin_fee >= 0`, `from_source_id <> to_source_id` |
| `budgets` | Anggaran per kategori per bulan | UNIQUE `(user_id, category_id, period_month)`, `period_month` tanggal 1, `alert_threshold` default 80 |
| `savings_goals` | Target tabungan | `CHECK target_amount > 0` |
| `savings_contributions` | Setoran tabungan | `CHECK amount > 0`, `goal_id` ON DELETE CASCADE |

Semua PK bertipe `UUID`, nominal `NUMERIC(15,2)` (tanpa `FLOAT`), dan seluruh foreign key `ON DELETE RESTRICT` kecuali `savings_contributions.goal_id`. Saldo sumber uang tidak disimpan, melainkan dihitung dinamis (REQ-SRC-5).

## Endpoint API

| Method | Endpoint | Auth | Keterangan |
|---|---|---|---|
| GET | `/api/v1/health` | - | Healthcheck |
| POST | `/api/v1/auth/register` | - | Registrasi akun + 14 kategori bawaan (`201`) |
| POST | `/api/v1/auth/login` | - | Login, mengembalikan token JWT (`200`) |
| PUT | `/api/v1/auth/password` | Bearer | Ubah kata sandi (`200`) |
| GET | `/api/v1/sources` | Bearer | Daftar sumber uang aktif + saldo terkini & total (`?includeInactive=true`) |
| POST | `/api/v1/sources` | Bearer | Tambah sumber uang (`201`) |
| PUT | `/api/v1/sources/:id` | Bearer | Ubah nama, jenis, saldo awal, atau status aktif sumber uang |
| DELETE | `/api/v1/sources/:id` | Bearer | Hapus permanen jika belum dipakai, arsipkan jika sudah dipakai (REQ-SRC-6) |
| GET | `/api/v1/categories?type=` | Bearer | Daftar kategori (`INCOME` / `EXPENSE`) |
| POST | `/api/v1/categories` | Bearer | Tambah kategori (`201`) |
| PUT | `/api/v1/categories/:id` | Bearer | Ubah nama kategori |
| DELETE | `/api/v1/categories/:id` | Bearer | Hapus kategori; dukung pindah data (`moveToCategoryId`) |
| GET | `/api/v1/transactions` | Bearer | Riwayat transaksi + filter (`from`, `to`, `sourceId`, `categoryId`, `type`, `search`), paginasi (`page`, `limit`) |
| POST | `/api/v1/transactions` | Bearer | Catat pemasukan/pengeluaran (`201`) + `budgetAlert` |
| PUT | `/api/v1/transactions/:id` | Bearer | Ubah transaksi + `budgetAlert` |
| DELETE | `/api/v1/transactions/:id` | Bearer | Hapus transaksi + `budgetAlert` |
| GET | `/api/v1/transfers` | Bearer | Riwayat transfer + filter (`from`, `to`, `sourceId`), paginasi (`page`, `limit`) |
| POST | `/api/v1/transfers` | Bearer | Catat transfer atomik (`201`) + transaksi biaya admin bila `adminFee > 0` |
| PUT | `/api/v1/transfers/:id` | Bearer | Ubah transfer secara atomik & sinkronkan biaya admin |
| DELETE | `/api/v1/transfers/:id` | Bearer | Hapus transfer beserta transaksi biaya admin terkait |
| GET | `/api/v1/budgets?month=YYYY-MM` | Bearer | Daftar anggaran beserta `usedAmount`, `remainingAmount`, `usedPercent`, `status` |
| POST | `/api/v1/budgets` | Bearer | Buat anggaran kategori pengeluaran (`201`) |
| PUT | `/api/v1/budgets/:id` | Bearer | Ubah `limitAmount` atau `alertThreshold` anggaran |
| DELETE | `/api/v1/budgets/:id` | Bearer | Hapus anggaran |
| GET | `/api/v1/reports/summary` | Bearer | Ringkasan pemasukan, pengeluaran, dan selisih (`?from=&to=&sourceId=`) |
| GET | `/api/v1/reports/by-category` | Bearer | Agregasi per kategori + persentase (`?from=&to=&sourceId=&type=`) |
| GET | `/api/v1/reports/trend` | Bearer | Tren arus kas per `day`, `week`, atau `month` (`?from=&to=&sourceId=&groupBy=`) |
| GET | `/api/v1/dashboard` | Bearer | Ringkasan dashboard (saldo aktif, arus kas bulan ini, anggaran kritis, 5 transaksi terbaru, target berjalan) |
| GET | `/api/v1/savings-goals` | Bearer | Daftar target tabungan beserta progres & status |
| POST | `/api/v1/savings-goals` | Bearer | Buat target tabungan (`201`; `initialAmount > 0` menjadi setoran pertama) |
| GET | `/api/v1/savings-goals/:id` | Bearer | Detail target tabungan beserta riwayat setoran dan `daysRemaining` |
| PUT | `/api/v1/savings-goals/:id` | Bearer | Ubah nama, nominal target, atau tanggal target |
| DELETE | `/api/v1/savings-goals/:id` | Bearer | Hapus target tabungan beserta seluruh setorannya (`ON DELETE CASCADE`) |
| POST | `/api/v1/savings-goals/:id/contributions` | Bearer | Tambah setoran tabungan (`201`) |
| PUT | `/api/v1/savings-goals/:id/contributions/:cid` | Bearer | Ubah setoran tabungan & hitung ulang progres/status |
| DELETE | `/api/v1/savings-goals/:id/contributions/:cid` | Bearer | Hapus setoran tabungan & hitung ulang progres/status |

Contoh `POST /api/v1/auth/register`:

```json
{ "name": "Nur", "email": "nur@example.com", "password": "minimal8karakter" }
```

Contoh `POST /api/v1/auth/login` (respons `200`):

```json
{
  "success": true,
  "message": "Login berhasil",
  "data": {
    "token": "<jwt>",
    "tokenType": "Bearer",
    "expiresIn": "7d",
    "user": { "id": "...", "name": "Nur", "email": "nur@example.com" }
  }
}
```

Contoh `PUT /api/v1/auth/password` (header `Authorization: Bearer <token>`):

```json
{ "oldPassword": "kata_sandi_lama", "newPassword": "kata_sandi_baru_min8" }
```

Format error terstruktur (error per kolom memudahkan aplikasi mobile menampilkan pesan di dekat input):

```json
{
  "success": false,
  "message": "Data yang dikirim tidak valid",
  "code": "VALIDATION_ERROR",
  "errors": [{ "field": "password", "message": "Kata sandi minimal 8 karakter" }]
}
```

Kode error utama: `VALIDATION_ERROR` (400), `INVALID_OLD_PASSWORD` (400), `CATEGORY_TYPE_MISMATCH` (400), `SAME_SOURCE` (400), `INVALID_CREDENTIALS` (401, pesan umum), `UNAUTHORIZED` / `INVALID_TOKEN` / `TOKEN_EXPIRED` (401), `NOT_FOUND` / `SOURCE_NOT_FOUND` / `CATEGORY_NOT_FOUND` / `TRANSACTION_NOT_FOUND` / `TRANSFER_NOT_FOUND` / `BUDGET_NOT_FOUND` / `SAVINGS_GOAL_NOT_FOUND` / `CONTRIBUTION_NOT_FOUND` (404), `EMAIL_ALREADY_EXISTS` / `SOURCE_NAME_EXISTS` / `CATEGORY_NAME_EXISTS` / `SOURCE_INACTIVE` / `CATEGORY_IN_USE` / `BUDGET_CONFLICT` / `BUDGET_ALREADY_EXISTS` / `INSUFFICIENT_BALANCE` / `TRANSFER_FEE_TRANSACTION` (409).

### Aturan Bisnis Khusus (Sumber Uang, Kategori, Transaksi)

- **Overdraft (`409 INSUFFICIENT_BALANCE`):** Jika pengeluaran melebihi saldo sumber uang, server mengembalikan `409` beserta detail `currentBalance`, `amount`, dan `shortfall`. Kirim `confirmOverdraft: true` pada request untuk tetap menyimpan (REQ-TRX-8).
- **Hapus / Pindah Kategori (`409 CATEGORY_IN_USE`):** Kategori yang masih dipakai transaksi atau anggaran ditolak `409` beserta jumlah pemakaian. Kirim `moveToCategoryId` (query atau body JSON) dengan kategori bertipe sama untuk memindahkan data secara atomik lalu menghapus kategori asal (REQ-CAT-4).
- **Peringatan Anggaran (`budgetAlert`):** Respons `POST`, `PUT`, dan `DELETE /api/v1/transactions` selalu menyertakan field `budgetAlert` bernilai `NEAR_LIMIT`, `EXCEEDED`, atau `null` tanpa menghalangi penyimpanan transaksi (REQ-BDG-5 s.d. 7).
- **Sumber Uang Arsip & Biaya Admin:** Sumber uang yang sudah dipakai transaksi/transfer diarsipkan (`is_active = false`) saat dihapus dan ditolak (`409 SOURCE_INACTIVE`) untuk transaksi baru. Transaksi biaya admin (`transferId` terisi) tidak dapat diubah/dihapus langsung dari `/transactions` (`409 TRANSFER_FEE_TRANSACTION`).

### Aturan Bisnis Khusus (Transfer, Anggaran, Laporan, Dashboard, Tabungan)

- **Transfer Atomik (`REQ-TRF-1..8`):** Dijalankan dalam satu Sequelize DB Transaction dengan penguncian baris terurut (bebas deadlock). Saldo asal dicek terhadap `amount + adminFee` (`409 INSUFFICIENT_BALANCE` kecuali `confirmOverdraft: true`). Jika `adminFee > 0`, transaksi `EXPENSE` dibuat/diubah/dihapus otomatis di sumber asal dengan `transfer_id` terisi. Nilai transfer tidak dihitung di anggaran maupun laporan arus kas.
- **Manajemen Anggaran (`REQ-BDG-1..8`):** Hanya untuk kategori `EXPENSE`, unik per `(user_id, category_id, period_month)` dengan `period_month` tanggal 1 (`YYYY-MM-01`). Pemakaian dihitung dari seluruh sumber uang dengan status `SAFE`, `NEAR_LIMIT`, atau `EXCEEDED`.
- **Laporan Keuangan & Dashboard (`REQ-RPT-1..7`, `REQ-DSH-1..6`):** Seluruh agregasi dijalankan di PostgreSQL hanya dari tabel `transactions` (tanpa transfer dan tabungan). Mendukung filter periode (default bulan berjalan), `sourceId`, serta tren `day|week|month`.
- **Target Tabungan (`REQ-SAV-1..11`):** Hanya pencatatan progres (tidak mengubah saldo, anggaran, maupun laporan). `initialAmount > 0` dicatat sebagai setoran pertama dalam DB transaction. `collectedAmount = SUM(amount)`, persentase dibatasi maksimal `100%`, status otomatis `Tercapai`/`Berjalan`, serta `isOverdue: true` (`statusLabel: "Terlambat"`) bila lewat `target_date` namun masih `Berjalan`.

## Log Pertemuan 9–13

| Pertemuan | Tanggal | Kegiatan / Progres | Status |
|---|---|---|---|
| 9 | Jumat, 13 Nov 2026 | Penentuan topik, ruang lingkup, dan inisiasi konsep MONEVA | Selesai |
| 10 | Jumat, 20 Nov 2026 | Draft awal SRS **v0.1** (22 Nov) dan revisi **v0.2** penambahan fitur Target Tabungan (24 Nov) | Selesai |
| 11 | Jumat, 27 Nov 2026 | Revisi SRS **v0.3** pemindahan diagram ke Appendix A dan swimlane Aktor/Sistem/Database (27 Nov); **v0.4** perapian Use Case Diagram (include/extend) | Selesai |
| 12 | Jumat, 4 Des 2026 | Revisi SRS **v0.5** diagram arsitektur dan Use Case (4 Des); **v0.6** analisis struktur basis data + Relational Analysis Table/RAT (5 Des) | Selesai |
| 13 | Jumat, 11 Des 2026 s.d. 17 Des | Review dan finalisasi SRS v0.6, persiapan environment, dan inisialisasi awal Backend | Selesai |

### Progres Pertemuan 13 (Backend)

| Tanggal | Progres | Status |
|---|---|---|
| 17 Des 2026 | Inisialisasi proyek Express.js: `package.json`, dependencies, struktur folder modular, `.env`/`.env.example`, `.gitignore`, `app.js`/`server.js`, endpoint `GET /api/v1/health`, handler error terpusat, dan uji otomatis healthcheck | Selesai |

## Log Pertemuan 14 (Backend)

| Tanggal | Progres | Status |
|---|---|---|
| 18 Des 2026 | Konfigurasi Sequelize + PostgreSQL lokal; 8 model tabel beserta relasi dan constraint sesuai SRS v0.6; autentikasi (Register + seeder kategori bawaan, Login JWT, Ubah Kata Sandi); 15 uji otomatis | Selesai |
| 19–20 Des 2026 | API Manajemen Sumber Uang (saldo dinamis + arsip/hapus), Manajemen Kategori (validasi duplikat + pindah kategori `moveToCategoryId`), dan Transaksi (CRUD, filter/pencarian/paginasi, overdraft `409`, `budgetAlert`); 43 uji otomatis lolos | Selesai |
| 20–21 Des 2026 | API Transfer atomik (+ biaya admin), Anggaran, Laporan (`summary`, `by-category`, `trend`), Dashboard, dan Target Tabungan + Setoran; verifikasi seluruh endpoint (61 uji otomatis lolos, 0 error) | Selesai (Backend 100%) |

## Rencana Selanjutnya

| Tahap | Rencana | Status |
|---|---|---|
| Pertemuan 14 (Mobile, 21–24 Des) | Aplikasi Android (Kotlin, Jetpack Compose, MVVM) | Belum dimulai |
| Pertemuan 15 (25 Des) | Evaluasi kelas dan penyempurnaan | Belum dimulai |
| Pertemuan 16 (26 Des) | Pengujian end-to-end, perbaikan akhir, dan finalisasi dokumentasi | Belum dimulai |
