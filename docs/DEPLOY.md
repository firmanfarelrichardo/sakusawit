# Panduan Deployment Produksi Lengkap — SAKU (Vercel + Neon PostgreSQL 17)

Panduan ini menjelaskan pilihan arsitektur database serta ringkasan lengkap deployment **SAKU (Sawit, Analisis, Kas, Untung)** dari nol hingga siap pakai pada infrastruktur **100% gratis tanpa kartu kredit**:

> **Panduan Khusus Per Platform (Step-by-Step UI Terbaru):**
> - Setup Database Neon PostgreSQL 17: [`docs/setup-neon.md`](./setup-neon.md)
> - Setup Hosting Web + API Serverless Vercel: [`docs/setup-vercel.md`](./setup-vercel.md)

- **Frontend Web/PWA & Backend API Serverless (1 Project):** **Vercel** (Hobby Free Tier, routing otomatis lewat `vercel.json`, `api/index.ts`, dan `apps/api/src/serverless.ts`).
- **Database Produksi:** **Neon PostgreSQL 17** (`AWS ap-southeast-1` Singapore, Free Tier dengan *auto-suspend* & *auto-wake* instan).
- **Database Pengembangan & Test Lokal:** **SQLite** (`apps/api/prisma/dev.db`, cepat & 100% offline).
- **Aplikasi Android `.apk` (Opsional):** **GitHub Actions** + **Capacitor 7** (`.github/workflows/android-apk.yml`) diarahkan ke URL produksi Vercel.

---

## Mengapa Neon PostgreSQL (Bukan Supabase) + Vercel?

| Aspek | **Neon PostgreSQL 17 (Direkomendasikan)** | Supabase Free Tier |
| :--- | :--- | :--- |
| **Perilaku saat sepi (idle)** | *Auto-suspend* setelah 5 menit, lalu **auto-wake otomatis (~300–800 ms)** saat ada request masuk. | **Auto-pause permanen** setelah 7 hari tanpa aktivitas; API langsung gagal (`P1001`) sampai di-restore manual di dashboard. |
| **Kesesuaian arsitektur SAKU** | Pure PostgreSQL 17 yang cocok dengan backend **NestJS 11 + Prisma 6 + JWT `HS256` + `scrypt`** milik SAKU sendiri. | Membawa layanan tambahan (Auth/Storage/PostgREST) yang tidak digunakan SAKU. |
| **Koneksi Serverless Vercel** | Menyediakan endpoint `-pooler` (`PgBouncer`) untuk runtime Vercel dan endpoint direct (`DIRECT_URL`) untuk migrasi & backup. | Memerlukan konfigurasi pooler terpisah (port `6543` vs `5432`) dan sering terkendala saat project ter-pause. |
| **Latensi Indonesia** | Tersedia region **AWS Singapore (`ap-southeast-1`)**. | Tersedia region Singapore/Eropa, tergantung pilihan awal project. |
| **Keamanan Tabel** | Mendukung penuh migrasi `ENABLE ROW LEVEL SECURITY` (RLS default deny-all) pada seluruh 12 tabel aplikasi. | Mendukung RLS, namun jika terlewat dapat terbuka ke API PostgREST (`anon`/`authenticated`). |

**Kesimpulan:** Gunakan **SQLite lokal (`file:./dev.db`)** untuk pengembangan harian (`npm run dev` & `npm run test`), dan gunakan **Neon PostgreSQL 17 + Vercel** untuk produksi. Mulai pembaruan terbaru, skrip otomatis `apps/api/scripts/ensure-prisma-client.cjs` sudah terpasang pada `dev`, `start`, `test`, `db:seed`, `db:seed:demo`, dan `db:pg:verify-rls` sehingga Prisma Client otomatis menyesuaikan provider (`sqlite` ↔ `postgresql`) sesuai `DATABASE_URL` tanpa error `P1012`.

---

## Prasyarat

1. Repository kode sudah berada di **GitHub** (branch `main` hijau pada CI).
2. Akun **Neon** (`https://console.neon.tech` — gratis tanpa kartu kredit).
3. Akun **Vercel** (`https://vercel.com` — gratis tanpa kartu kredit, login via GitHub).
4. **Node.js 22+** dan **npm** terpasang di komputer lokal (hanya untuk menjalankan migrasi SQL, seed awal, dan verifikasi RLS ke Neon).

---

## Tahap 1 — Siapkan Database Produksi di Neon (AWS Singapore)

1. Login ke **Neon Console** (`https://console.neon.tech`).
2. Klik **New Project**, lalu isi konfigurasi berikut:
   - **Project name:** `sakusawit`
   - **Postgres version:** `17`
   - **Cloud provider:** `AWS`
   - **Region:** **`Asia Pacific (Singapore) — ap-southeast-1`** *(wajib Singapore agar latensi dari Indonesia rendah)*.
3. Setelah project selesai dibuat, buka menu **Connect** / **Connection Details**, pilih driver **Prisma** atau **Connection string**, lalu salin **2 URL berbeda**:

   - **1) `DATABASE_URL` (Pooled connection — untuk runtime NestJS/Vercel):**
     - Aktifkan toggle **Connection pooling (ON)**.
     - Hostname berakhiran `-pooler` (contoh: `ep-xxxx-pooler.ap-southeast-1.aws.neon.tech`).
     - Pastikan parameter query menyertakan `?sslmode=require&pgbouncer=true`.
     - Format akhir:
       ```text
       postgresql://neondb_owner:<PASSWORD>@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true
       ```

   - **2) `DIRECT_URL` (Direct connection — khusus `prisma migrate deploy` & backup `pg_dump`):**
     - Matikan toggle **Connection pooling (OFF)**.
     - Hostname **tanpa** `-pooler` (contoh: `ep-xxxx.ap-southeast-1.aws.neon.tech`).
     - Format akhir:
       ```text
       postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
       ```

> **Catatan:** Jika Neon menambahkan parameter `&channel_binding=require` dan Prisma CLI di lingkungan lokal Anda mengalami kendala koneksi, hapus parameter `channel_binding=require` sehingga tersisa `?sslmode=require&pgbouncer=true` (untuk `DATABASE_URL`) dan `?sslmode=require` (untuk `DIRECT_URL`). **Jangan pernah commit file `.env` atau password database ke Git.**

---

## Tahap 2 — Jalankan Migrasi 12 Tabel (RLS Deny-All) & Seed Awal ke Neon

Jalankan langkah berikut dari root repository (`sakusawit`) di PowerShell:

1. Pastikan file lokal `apps/api/.env` sudah tersedia (salin dari template jika belum ada):
   ```powershell
   Copy-Item apps\api\.env.example apps\api\.env
   ```
2. Buka `apps/api/.env`, beri komentar pada baris SQLite (`# DATABASE_URL="file:./dev.db"`), lalu tempelkan sementara `DATABASE_URL` dan `DIRECT_URL` Neon dari Tahap 1:
   ```env
   # DATABASE_URL="file:./dev.db"
   DATABASE_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true"
   DIRECT_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
   JWT_SECRET="<minimal-32-karakter-acak>"
   JWT_EXPIRES_IN="30d"
   PORT=3001
   ```
3. Jalankan validasi skema, generate Prisma Client PostgreSQL, deploy 5 migrasi SQL resmi, seed 5 referensi harga TBS publik, dan verifikasi keamanan RLS:
   ```powershell
   npm run build -w @sawit/shared
   npm run db:pg:validate
   npm run db:pg:generate
   npm run db:pg:deploy
   npm run db:seed
   npm run db:pg:verify-rls
   ```
4. Pastikan output `npm run db:pg:verify-rls` menampilkan seluruh **12 tabel** berstatus `[OK]` dan pesan akhir:
   ```text
   [INFO] Referensi harga TBS publik tersimpan: 5 baris
   VERIFIKASI POSTGRESQL + RLS DENY-ALL (NEON): LULUS 100%.
   ```
   *(12 tabel terverifikasi: `users`, `workspaces`, `workspace_members`, `estates`, `tbs_price_references`, `harvest_records`, `transaction_categories`, `transactions`, `audit_logs`, `refresh_tokens`, `receipt_attachments`, `payment_events`.)*

5. *(Opsional — khusus staging/showcase)* Jika Anda ingin menyertakan akun demo (`demo@sakusawit.com`, `manager@sakusawit.com`, `mandor@sakusawit.com` beserta 5 kebun, 18 panen, dan 18 transaksi kas):
   ```powershell
   npm run db:seed:demo
   ```
   > **Peringatan Keamanan:** Jangan jalankan `db:seed:demo` pada database produksi publik kecuali Anda memang berniat menyediakan akun demo dengan kata sandi publik `password`.

6. **Kembalikan `apps/api/.env` lokal ke SQLite setelah migrasi Neon selesai** agar pengembangan lokal tetap cepat dan tidak menyentuh data produksi:
   - Aktifkan kembali `DATABASE_URL="file:./dev.db"` dan beri komentar pada baris `DATABASE_URL`/`DIRECT_URL` Neon di `apps/api/.env`.
   - Anda **tidak perlu** repot menjalankan `prisma generate` manual lagi: saat menjalankan `npm run dev`, `npm run test`, `npm run db:seed`, atau `npm run db:seed:demo`, skrip `apps/api/scripts/ensure-prisma-client.cjs` otomatis mendeteksi `DATABASE_URL` dan menyinkronkan Prisma Client ke SQLite (atau PostgreSQL jika `.env` memakai Neon).

---

## Tahap 3 — Generate Secret Produksi (Fail-Closed)

Backend `@sawit/api` menerapkan validasi *fail-closed* saat startup:
- `JWT_SECRET` **wajib** minimal 32 karakter (server menolak boot bila kurang).
- `BILLING_WEBHOOK_SECRET` **wajib** minimal 32 karakter agar endpoint webhook pembayaran `/api/v1/billing/webhook` aktif dan terverifikasi HMAC-SHA256 (`timingSafeEqual`).

Buat 2 secret acak 64 karakter hex yang **berbeda** (jangan gunakan secret dev lokal):

```powershell
# Secret 1: untuk JWT_SECRET di Vercel
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"

# Secret 2: untuk BILLING_WEBHOOK_SECRET di Vercel
node -e "console.log('BILLING_WEBHOOK_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

Simpan kedua nilai tersebut secara aman untuk dimasukkan ke Vercel Environment Variables pada Tahap 5.

---

## Tahap 4 — Siapkan Branch `production` (Bersih Tanpa Docs & File Sampah)

Repository ini menerapkan aturan kebersihan branch `production`:
- Branch `production` dilarang memuat folder `docs/`, seluruh file `*.md` (`README.md`, `AGENTS.md`, `DESIGN.md`, `AKUN_DEMO.md`, `CHANGELOG.md`, `progres.md`), maupun file sampah (`*.db`, `*.sqlite`, `*.log`, `*.dump`, dll.).
- Jangan melakukan `git merge main` langsung ke `production` karena `.github/workflows/production-guard.yml` akan otomatis menolak PR yang membawa file terlarang.

**Cara merilis kode dari `main` ke `production`:**
1. Pastikan seluruh perubahan terbaru sudah di-commit dan di-push ke branch `main`, serta workflow CI (`.github/workflows/ci.yml`) berstatus hijau.
2. Buka repository GitHub Anda → tab **Actions**.
3. Pilih workflow **Release ke Production (Tanpa Docs & Sampah)** (`.github/workflows/release-production.yml`).
4. Klik **Run workflow** → biarkan `source_branch = main` → klik **Run workflow**.
5. Tunggu hingga selesai; branch `production` kini otomatis tersinkronisasi dengan kode bersih siap deploy ke Vercel.

---

## Tahap 5 — Deploy Web + API ke Vercel (1 Project Monorepo)

Konfigurasi Vercel sudah tersedia di `vercel.json`:
- **Install Command:** `npm ci`
- **Build Command:** `npm run build -w @sawit/shared && npm run db:pg:generate -w @sawit/api && npm run build -w @sawit/api && npm run build -w @sawit/web`
- **Output Directory:** `apps/web/dist`
- **Serverless Function:** `api/index.ts` (`maxDuration: 30s`, otomatis menyertakan `apps/api/dist/**`, `packages/shared/dist/**`, dan `node_modules/.prisma/client/**`).
- **Routing (`rewrites`):** `/api/*` dan `/health` diteruskan ke `/api/index`, sedangkan seluruh route lainnya diarahkan ke `/index.html` (SPA fallback).
- **Security Headers:** otomatis menyertakan `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Strict-Transport-Security`.

**Langkah di Vercel Dashboard (`https://vercel.com/new`):**

1. Klik **Add New... → Project**, lalu **Import** repository GitHub `sakusawit`.
2. Pada bagian **Configure Project**:
   - **Framework Preset:** biarkan `Other` (otomatis membaca `vercel.json`).
   - **Root Directory:** biarkan `.` (root monorepo).
   - **Build and Output Settings:** biarkan default (jangan override agar mengikuti `vercel.json`).
3. Buka bagian **Environment Variables**, lalu tambahkan seluruh variabel berikut untuk **Production** (dan **Preview** bila diperlukan):

   | Name | Value | Wajib? | Keterangan |
   | :--- | :--- | :---: | :--- |
   | `NODE_ENV` | `production` | **Ya** | Mengaktifkan HSTS & mode produksi Helmet. |
   | `DATABASE_URL` | URL **Pooled** Neon (`-pooler` + `?sslmode=require&pgbouncer=true`) | **Ya** | Dipakai runtime serverless Prisma. |
   | `DIRECT_URL` | URL **Direct** Neon (tanpa `-pooler`, `?sslmode=require`) | **Ya** | Diperlukan skema `schema.postgresql.prisma`. |
   | `JWT_SECRET` | 64 karakter hex dari Tahap 3 | **Ya** | Fail-closed jika `< 32` karakter. |
   | `JWT_EXPIRES_IN` | `30d` | Opsional | Default `30d`. |
   | `BILLING_WEBHOOK_SECRET` | 64 karakter hex berbeda dari Tahap 3 | **Ya** (jika fitur billing aktif) | Verifikasi HMAC-SHA256 `/api/v1/billing/webhook`. |
   | `CORS_ORIGINS` | `capacitor://localhost,http://localhost` | Opsional* | Tambahkan domain kustom (pisahkan koma) bila ada. |

   > *Domain produksi & preview Vercel (`VERCEL_URL` dan `VERCEL_PROJECT_PRODUCTION_URL`) otomatis diizinkan di `apps/api/src/bootstrap.ts`. Tambahkan `CORS_ORIGINS` jika diakses dari aplikasi Android `.apk` (`capacitor://localhost,http://localhost`) atau custom domain tambahan.*

4. Klik **Deploy** dan tunggu proses build selesai (~1–3 menit).
5. **(Direkomendasikan) Arahkan Production Branch Vercel ke `production`:**
   - Setelah deploy pertama selesai, buka **Project Settings → Git → Production Branch**.
   - Ubah dari `main` ke **`production`**, lalu klik **Save**.
   - Dengan ini, push dokumentasi/eksperimen di `main` tidak memicu deploy produksi sampai Anda menjalankan workflow **Release ke Production (Tanpa Docs & Sampah)**.

---

## Tahap 6 — Verifikasi Produksi (Smoke Test End-to-End)

Setelah deploy sukses dan Anda memperoleh URL produksi (misalnya `https://sakusawit.vercel.app`):

1. **Cek Health Endpoint API:**
   ```powershell
   Invoke-RestMethod "https://<DOMAIN-VERCEL-ANDA>/health"
   ```
   Harus mengembalikan:
   ```json
   { "status": "ok", "service": "saku-api" }
   ```

2. **Cek Data Seed Harga TBS Publik dari Neon:**
   ```powershell
   Invoke-RestMethod "https://<DOMAIN-VERCEL-ANDA>/api/v1/public/price-references"
   ```
   Harus mengembalikan 5 referensi harga TBS publik di properti `data`.

3. **Cek Security Headers Produksi:**
   ```powershell
   (Invoke-WebRequest "https://<DOMAIN-VERCEL-ANDA>/health" -UseBasicParsing).Headers | Format-Table
   ```
   Pastikan muncul `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, dan `Strict-Transport-Security`.

4. **Uji Alur Pengguna di Browser (Desktop & HP):**
   - Buka `https://<DOMAIN-VERCEL-ANDA>/` → pastikan Landing Page & Kalkulator TBS berjalan normal tanpa login.
   - Uji **Daftar akun baru** → buat kebun → catat panen → reload browser → pastikan status sinkronisasi hijau (`Tersinkron`).
   - Buka menu **Akun / Pengaturan**:
     - Uji **Simpan Profil** (`PUT /api/v1/settings/profile`) dan pastikan role akun tetap terjaga.
     - Uji **Ganti Kata Sandi** (`PUT /api/v1/settings/password`) lalu login ulang dengan kata sandi baru.
   - Uji mode **Offline** (matikan jaringan di DevTools) → catat panen/pengeluaran → nyalakan jaringan kembali → pastikan Delta Sync otomatis mengirim data tertunda tanpa duplikasi.

---

## Tahap 7 — (Opsional) Build Android `.apk` Terhubung ke Vercel

Workflow otomatis tersedia di `.github/workflows/android-apk.yml` (menggunakan Node 22 + Java 21 + Capacitor 7 + Gradle):

1. Buka repository GitHub Anda → **Settings → Secrets and variables → Actions → tab Variables**.
2. Klik **New repository variable**:
   - **Name:** `VITE_API_BASE_URL`
   - **Value:** `https://<DOMAIN-VERCEL-ANDA>/api/v1`
3. Pastikan `CORS_ORIGINS` di Vercel menyertakan `capacitor://localhost,http://localhost`.
4. Buka tab **Actions** → pilih workflow **Build Android APK (Capacitor)** → klik **Run workflow** (atau buat Git tag `v1.x.x`).
5. Setelah selesai, unduh artifact **`sakusawit-android-apk`** dari halaman workflow run untuk dipasang di perangkat Android.

---

## Tahap 8 — Operasional, Rilis Ulang, Backup & Troubleshooting

### Rilis Pembaruan Kode & Migrasi Skema Baru
1. Bila ada migrasi Prisma baru (`apps/api/prisma/migrations/`), jalankan `npm run db:pg:deploy` dan `npm run db:pg:verify-rls` dengan `DIRECT_URL` Neon **sebelum** deploy kode baru.
2. Push perubahan ke `main`, pastikan CI hijau, lalu jalankan workflow GitHub Actions **Release ke Production (Tanpa Docs & Sampah)** agar Vercel otomatis membangun ulang dari branch `production`.

### Backup Berkala Database Neon
Gunakan skrip resmi `apps/api/scripts/backup-postgres.ps1` (memerlukan `pg_dump` dari PostgreSQL 17 client tools):
```powershell
$env:DIRECT_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
.\apps\api\scripts\backup-postgres.ps1
```
Untuk penjadwalan otomatis di Windows Task Scheduler, lihat `apps/api/scripts/register-backup-task.ps1`.

### Troubleshooting Umum

| Gejala / Error | Penyebab | Solusi |
| :--- | :--- | :--- |
| `PrismaClientInitializationError (P1012): URL must start with file:` atau `postgresql:` | Prisma Client di `node_modules/.prisma/client` belum cocok dengan `DATABASE_URL`. | Jalankan `npm run dev` / `npm run test` (kini otomatis menyinkronkan via `ensure-prisma-client.cjs`), atau manual: `npm run db:generate` (SQLite) / `npm run db:pg:generate` (Neon). |
| `Error: P1001 Can't reach database server` | Menggunakan URL Supabase yang sudah ter-pause atau salah host/port Neon. | Pastikan memakai URL **Neon** aktif (`DATABASE_URL` dengan `-pooler`, `DIRECT_URL` tanpa `-pooler`) dan cek status project di Neon Console. |
| `EPERM` rename `query_engine-windows.dll.node` di Windows | Proses `npm run dev` masih berjalan dan mengunci DLL Prisma saat menjalankan `prisma generate` / `db push`. | Hentikan terminal `npm run dev` (`Ctrl+C`), jalankan perintah Prisma, lalu nyalakan ulang `npm run dev`. |
| Request pertama ke Vercel terasa lambat ~1–2 detik | Cold start serverless Vercel + *auto-wake* Neon (~300–800 ms) setelah idle 5 menit. | Normal untuk Free Tier; request berikutnya langsung cepat (<100 ms). |
| API mengembalikan error saat startup `JWT_SECRET` | Variabel `JWT_SECRET` di Vercel belum diisi atau kurang dari 32 karakter. | Set `JWT_SECRET` minimal 32 karakter di Vercel Environment Variables lalu **Redeploy**. |
