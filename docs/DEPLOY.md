# Panduan Deployment Produksi dari 0 Hingga Selesai (Vercel + Neon PostgreSQL)

Panduan ini menjelaskan langkah demi langkah men-deploy **SAKU (Sawit, Analisis, Kas, Untung)** ke infrastruktur **100% gratis tanpa kartu kredit/rekening**:
- **Frontend Web/PWA & Backend API Serverless:** **Vercel** (Hobby Free Tier, tidak tidur setiap 15 menit).
- **Database PostgreSQL 17:** **Neon** (Free Tier, auto-suspend saat sepi & auto-wake instan ~300–800 ms saat ada request — tidak mati/pause permanen seperti Supabase 7 hari).
- **Android `.apk` (Opsional):** **GitHub Actions** + **Capacitor 7** yang diarahkan ke URL Vercel.

---

## Prasyarat

1. Akun **GitHub** (repository kode sudah di-push ke GitHub).
2. Akun **Neon** (daftar gratis di `https://neon.tech` menggunakan GitHub/Google/Email — tanpa kartu kredit).
3. Akun **Vercel** (daftar gratis di `https://vercel.com` menggunakan GitHub — tanpa kartu kredit).
4. **Node.js 22+** dan **npm** terpasang di komputer lokal (untuk menjalankan migrasi & seed awal ke Neon).

---

## Tahap 1 — Siapkan Database Produksi di Neon (AWS Singapore)

1. Login ke **Neon Console** (`https://console.neon.tech`).
2. Klik **New Project** dan isi:
   - **Project name:** `sawitkalkulator`
   - **Postgres version:** `17`
   - **Cloud provider:** `AWS`
   - **Region:** **`Asia Pacific (Singapore) — ap-southeast-1`** *(wajib pilih Singapore agar latensi dari Indonesia rendah)*.
3. Setelah project selesai dibuat, buka tab **Connection Details** (atau klik **Connect**):
   - **Ambil `DATABASE_URL` (Pooled connection):**
     - Centang/pilih toggle **Connection pooling** (ON).
     - Hostname akan berakhiran `-pooler` (contoh: `ep-xxxx-pooler.ap-southeast-1.aws.neon.tech`).
     - Pastikan parameter akhir memiliki `?sslmode=require&pgbouncer=true`.
     - Contoh format:
       ```text
       postgresql://neondb_owner:<PASSWORD>@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true
       ```
   - **Ambil `DIRECT_URL` (Direct connection):**
     - Matikan toggle **Connection pooling** (OFF).
     - Hostname **tanpa** `-pooler` (contoh: `ep-xxxx.ap-southeast-1.aws.neon.tech`).
     - Contoh format:
       ```text
       postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
       ```

> **Catatan Keamanan:** Jangan pernah commit connection string atau password database ke Git.

---

## Tahap 2 — Migrasi Skema & Seed Data Awal ke Neon

Jalankan langkah berikut dari root repository (`c:\laragon\www\sawitkalkulator`) di terminal PowerShell:

1. Pastikan file `apps/api/.env` sudah ada (salin dari contoh jika belum):
   ```powershell
   Copy-Item apps\api\.env.example apps\api\.env
   ```
2. Buka `apps/api/.env`, lalu isi sementara/lokal dengan URL Neon dari Tahap 1 dan `JWT_SECRET` minimal 32 karakter:
   ```env
   DATABASE_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true"
   DIRECT_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
   JWT_SECRET="<ganti-dengan-string-acak-minimal-32-karakter>"
   JWT_EXPIRES_IN="30d"
   PORT=3001
   ```
3. Validasi, generate Prisma Client PostgreSQL, jalankan migrasi, isi seed harga TBS publik, dan verifikasi RLS:
   ```powershell
   npm run db:pg:validate
   npm run db:pg:generate
   npm run db:pg:deploy
   npm run db:seed
   npm run db:pg:verify-rls
   ```
   Pastikan output terakhir menampilkan:
   - `VERIFIKASI SUPABASE POSTGRESQL + RLS DENY-ALL: LULUS 100%.` (menandakan seluruh 10 tabel aktif + RLS `ENABLE ROW LEVEL SECURITY` terpasang).
4. *(Penting untuk dev lokal)* Jika setelah ini Anda ingin kembali menjalankan test lokal berbasis SQLite (`npm run test`), kembalikan `DATABASE_URL="file:./dev.db"` di `apps/api/.env` dan jalankan:
   ```powershell
   npm run db:generate
   ```

---

## Tahap 3 — Generate `JWT_SECRET` Produksi

`apps/api` menerapkan validasi *fail-closed*: server menolak start jika `JWT_SECRET` kurang dari 32 karakter. Buat secret acak 64 karakter hex dengan Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Simpan hasil output tersebut untuk dimasukkan ke Vercel pada tahap berikutnya (jangan gunakan secret yang sama dengan dev lokal).

---

## Tahap 4 — Deploy Web + API ke Vercel (1 Project)

Repository sudah dilengkapi konfigurasi siap pakai:
- `vercel.json`: membangun `@sawit/shared` → Prisma PostgreSQL client → `@sawit/api` → `@sawit/web`, mengarahkan `/api/*` dan `/health` ke serverless function `api/index.ts`, serta SPA fallback ke `apps/web/dist/index.html`.
- `api/index.ts` & `apps/api/src/serverless.ts`: entrypoint NestJS Express serverless dengan cold-start caching.

Langkah di **Vercel Dashboard** (`https://vercel.com/new`):

1. Klik **Add New... → Project**, lalu **Import** repository GitHub `sawitkalkulator`.
2. Pada bagian **Configure Project**:
   - **Framework Preset:** biarkan `Other` (otomatis terbaca dari `vercel.json`).
   - **Root Directory:** biarkan `.` (root monorepo).
   - **Build and Output Settings:** biarkan default (otomatis mengikuti `vercel.json`).
3. Buka bagian **Environment Variables**, lalu tambahkan variabel berikut untuk environment **Production** (dan **Preview** bila perlu):

   | Name | Value | Wajib? |
   | :--- | :--- | :--- |
   | `NODE_ENV` | `production` | Ya |
   | `DATABASE_URL` | URL **Pooled** Neon (`-pooler` + `?sslmode=require&pgbouncer=true`) | Ya |
   | `DIRECT_URL` | URL **Direct** Neon (tanpa `-pooler`, `?sslmode=require`) | Ya |
   | `JWT_SECRET` | Hasil generate 64 karakter hex dari Tahap 3 | Ya |
   | `JWT_EXPIRES_IN` | `30d` | Opsional (default `30d`) |
   | `CORS_ORIGINS` | `capacitor://localhost,http://localhost` | Opsional* |

   > *Domain Vercel (`VERCEL_URL` dan `VERCEL_PROJECT_PRODUCTION_URL`) otomatis diizinkan di `apps/api/src/bootstrap.ts`. Tambahkan `CORS_ORIGINS` hanya jika aplikasi Android `.apk` atau domain kustom tambahan mengakses API.*

4. Klik **Deploy** dan tunggu proses build selesai (~1–3 menit).

---

## Tahap 5 — Verifikasi Production (Smoke Test)

Setelah deploy berhasil dan Anda mendapatkan URL (misalnya `https://sawitkalkulator.vercel.app`):

1. **Cek Health Endpoint API:**
   Buka di browser atau jalankan di PowerShell:
   ```powershell
   Invoke-RestMethod "https://<DOMAIN-VERCEL-ANDA>/health"
   ```
   Harus mengembalikan JSON:
   ```json
   { "status": "ok", "service": "saku-api" }
   ```
2. **Cek Data Seed Harga TBS Publik dari Neon:**
   ```powershell
   Invoke-RestMethod "https://<DOMAIN-VERCEL-ANDA>/api/v1/public/price-references"
   ```
   Harus mengembalikan daftar `data` referensi harga TBS yang sudah di-seed di Tahap 2.
3. **Cek Web App & Kalkulator Publik:**
   - Buka `https://<DOMAIN-VERCEL-ANDA>/` di browser HP/desktop.
   - Pastikan kalkulator TBS berjalan normal tanpa login.
   - Uji **Daftar / Masuk** akun baru, buat kebun/catat panen, lalu refresh halaman untuk memastikan data tersimpan ke Neon dan sinkronisasi berjalan.
4. **Cek Security Headers:**
   Pastikan response header mengandung `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, dan `Strict-Transport-Security`.

---

## Tahap 6 — (Opsional) Build Android `.apk` Terhubung ke Production Vercel

Workflow GitHub Actions sudah tersedia di `.github/workflows/android-apk.yml`:

1. Buka repository GitHub Anda → **Settings → Secrets and variables → Actions → tab Variables**.
2. Klik **New repository variable**:
   - **Name:** `VITE_API_BASE_URL`
   - **Value:** `https://<DOMAIN-VERCEL-ANDA>/api/v1`
3. Buka tab **Actions** → pilih workflow **Build Android APK (Capacitor)** → klik **Run workflow** (atau push tag `v1.0.0`).
4. Setelah selesai, unduh artifact `sawitkalkulator-android-apk` dari halaman workflow run.

---

## Pemeliharaan & Update Selanjutnya

- **Deploy otomatis:** Setiap push ke branch utama (`main`) di GitHub otomatis memicu build & deploy baru di Vercel.
- **Perubahan skema database di masa depan:** Setelah menambah migrasi Prisma baru, jalankan `npm run db:pg:deploy` dengan `DIRECT_URL` mengarah ke Neon sebelum/bersamaan dengan deploy kode baru.
- **Backup database:** Gunakan `apps/api/scripts/backup-postgres.ps1` dengan `DIRECT_URL` Neon untuk membuat snapshot `pg_dump` terkompresi secara berkala.
