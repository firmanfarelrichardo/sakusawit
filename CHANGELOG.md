# Changelog — SAKU (Sawit, Analisis, Kas, Untung)

Seluruh perubahan penting proyek **SAKU (Sawit, Analisis, Kas, Untung)** dicatat pada berkas ini.

## [1.0.0] — 2026-12-22

### Ditambahkan
- **Mesin Domain Tunggal (`@sawit/shared`):**
  - Kalkulator panen TBS exact `decimal.js` (`ROUND_HALF_UP`) untuk Bruto, Tara, Sortasi %, Netto, Pendapatan Kotor, Biaya Panen (`per_kg`, `per_bunch`, `flat`), Kasbon/Potongan Lain, BJR, Harga Efektif/kg, dan HPP/kg.
  - Formatter Nota WhatsApp dan formatter struk thermal **ESC/POS 58mm** (32 kolom + perintah inisialisasi & potong kertas).
  - Definisi kuota paket SaaS (`free`, `pro`, `ram_business`) dan skema validasi Zod ketat.
- **Backend Multi-Tenant NestJS 11 + Prisma 6 (`@sawit/api`):**
  - Autentikasi JWT `HS256` (fail-closed `JWT_SECRET >= 32 chars`), `scrypt` + `timingSafeEqual`, serta **rotasi refresh token** dengan deteksi penggunaan ulang (*reuse detection*).
  - Isolasi multi-tenant `workspaceId`, pencatatan panen atomik (`$transaction`), snapshot harga permanen (`pricePerKgSnapshot`), laporan Laba/Rugi & HPP/kg, ekspor CSV aman formula-injection, dan **Delta Sync** dua arah (`/api/v1/sync/push` & `/pull`).
  - Kolaborasi multi-peran (**Pemilik / Manajer / Mandor**) via `RolesGuard` dan `/api/v1/members` (Mandor diblokir `403` dari laporan profit, ekspor CSV, pemasukan manual, hapus kebun, dan hapus akun).
  - Unggah foto nota timbang RAM (`/api/v1/attachments`) dengan validasi magic-byte JPEG/WebP, batas `<=300 KB`, dan kunci penyimpanan acak.
  - Kuota paket freemium dan webhook pembayaran lokal (`/api/v1/billing/webhook`) dengan verifikasi HMAC-SHA256 `crypto.timingSafeEqual`, jendela anti-replay 5 menit, dan ledger idempoten (`payment_events`).
  - Skema produksi PostgreSQL 17 (`schema.postgresql.prisma`), 5 migrasi SQL resmi dengan **RLS default deny-all** (12/12 tabel), skrip backup `backup-postgres.ps1`, dan konfigurasi deploy produksi (`Dockerfile`, `vercel.json`).
- **Frontend Local-First SPA, PWA & Android APK (`@sawit/web`):**
  - 100% offline-first berbasis **Dexie.js (IndexedDB)** dengan sinkronisasi cloud otomatis, halaman publik `/privacy-policy` (UU PDP No. 27/2022) & `/terms`, preview & cetak Bluetooth thermal 58mm, kompresi foto nota client-side, manajemen tim multi-peran, serta paket billing di menu Pengaturan.
  - Proyek Android Capacitor 7 (`versionName = 1.0.0`, `versionCode = 1`) dan pipeline CI/APK otomatis di GitHub Actions.
