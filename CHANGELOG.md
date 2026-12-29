# Changelog — SAKU (Sawit, Analisis, Kas, Untung)

Seluruh perubahan penting proyek **SAKU (Sawit, Analisis, Kas, Untung)** dicatat pada berkas ini.

## [1.0.0] — 2026-12-29

### Ditambahkan
- **Mesin Domain Tunggal (`@sawit/shared`):**
  - Kalkulator panen TBS exact `decimal.js` (`ROUND_HALF_UP`) untuk Bruto, Tara, Sortasi %, Netto, Pendapatan Kotor, Biaya Panen (`per_kg`, `per_bunch`, `flat`), Kasbon/Potongan Lain, BJR, Harga Efektif/kg, dan HPP/kg.
  - Formatter Nota WhatsApp ringkas dan formatter struk thermal **ESC/POS 58mm** (32 kolom + perintah inisialisasi & potong kertas).
  - Definisi kuota paket SaaS (`free`, `pro`, `ram_business`) dan skema validasi Zod ketat.
- **Backend Multi-Tenant NestJS 11 + Prisma 6 (`@sawit/api`):**
  - Autentikasi JWT `HS256` (fail-closed `JWT_SECRET >= 32 chars`), `scrypt` + `timingSafeEqual`, serta **rotasi refresh token** dengan deteksi penggunaan ulang (*reuse detection*).
  - Isolasi multi-tenant `workspaceId`, pencatatan & edit panen atomik (`POST`/`PUT /api/v1/harvests`) dengan `$transaction` dan rekalkulasi otomatis buku kas & referensi harga terkait, snapshot harga permanen (`pricePerKgSnapshot`), edit transaksi manual (`PUT /api/v1/transactions/:clientUuid`), kategori transaksi kustom, laporan Laba/Rugi & HPP/kg, ekspor CSV aman formula-injection, dan **Delta Sync** dua arah (`/api/v1/sync/push` & `/pull`).
  - Kolaborasi multi-peran (**Pemilik / Manajer / Mandor**) via `RolesGuard` dan `/api/v1/members` (Mandor diblokir `403` dari laporan profit, ekspor CSV, pemasukan manual, hapus kebun, dan hapus akun).
  - Unggah foto nota timbang RAM (`/api/v1/attachments`) dengan validasi magic-byte JPEG/WebP, batas `<=300 KB`, dan kunci penyimpanan acak.
  - Kuota paket freemium dan webhook pembayaran lokal (`/api/v1/billing/webhook`) dengan verifikasi HMAC-SHA256 `crypto.timingSafeEqual`, jendela anti-replay 5 menit, dan ledger idempoten (`payment_events`).
  - Skema produksi PostgreSQL 17 (`schema.postgresql.prisma`) untuk Neon PostgreSQL, 5 migrasi SQL resmi dengan **RLS default deny-all** (12/12 tabel), skrip backup `backup-postgres.ps1`, skrip seed demo, dan konfigurasi deploy produksi (`Dockerfile`, `vercel.json`).
- **Frontend Local-First SPA, PWA & Android APK (`@sawit/web`):**
  - 100% offline-first berbasis **Dexie.js (IndexedDB)** dengan isolasi data lintas workspace, guard sinkronisasi anti-duplikat, exponential backoff, serta auto-sync berkala & saat aplikasi kembali aktif.
  - Kalkulator TBS dengan format input pemisah ribuan/desimal Indonesia, modal edit riwayat panen (`EditHarvestModal`) dengan pratinjau langsung, cetak Bluetooth thermal 58mm & cetak struk browser 58mm dinamis.
  - Buku Kas dengan edit transaksi manual & panen terkait, `CategoryPicker` dengan filter grup, `CategoryManagerModal` (tambah, ubah, ganti nama grup, arsip hapus), serta `ConfirmDeleteModal` terpadu.
  - Halaman Laporan dengan filter periode (Hari Ini, Mingguan, Bulanan, Tahunan), grafik donat interaktif komposisi pemasukan & pengeluaran, serta fitur edit referensi harga TBS.
  - Tema mode gelap **Midnight Slate Liquid Glass (`#0F131A`)**, showcase Landing Page interaktif (simulasi kalkulator TBS, grafik HPP/kg, mode offline-first, pratinjau peran), halaman publik `/privacy-policy` (UU PDP No. 27/2022) & `/terms`, manajemen tim multi-peran, serta paket billing di menu Pengaturan.
  - Proyek Android Capacitor 7 (`versionName = 1.0.0`, `versionCode = 1`) dan pipeline CI/APK & rilis production otomatis di GitHub Actions.
