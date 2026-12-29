# Panduan Setup Hosting Produksi — Vercel (SAKU / SakuSawit)

Dokumen ini adalah panduan langkah demi langkah **khusus deploy ke Vercel** berdasarkan tampilan terbaru **Vercel Dashboard** (`https://vercel.com`) untuk monorepo **SakuSawit** (1 project menampung **Frontend React 19 PWA** + **Backend NestJS 11 Serverless API**).

> **Prasyarat Wajib:** Selesaikan terlebih dahulu [`docs/setup-neon.md`](./setup-neon.md) agar database Neon PostgreSQL 17 sudah termigrasi (12 tabel + RLS deny-all) dan Anda sudah memiliki **`DATABASE_URL`** (pooled `-pooler`) serta **`DIRECT_URL`** (unpooled).

---

## Arsitektur Deployment Vercel yang Sudah Disiapkan di Repo

Seluruh konfigurasi sudah siap di `vercel.json` dan tidak perlu diubah manual:

- **Install Command:** `npm ci --include=dev` *(memastikan `devDependencies` seperti TypeScript types & Vite selalu terpasang saat build)*
- **Build Command:** `npm run build -w @sawit/shared && npm run db:pg:generate -w @sawit/api && npm run build -w @sawit/api && npm run build -w @sawit/web`
- **Output Directory:** `apps/web/dist` (statis React SPA + PWA)
- **Serverless API Entrypoint:** `api/index.ts` → memuat `apps/api/dist/serverless.js` (`maxDuration: 30s`, otomatis menyertakan Prisma Client `rhel-openssl-3.0.x`).
- **Routing (`rewrites`):**
  - `/api/(.*)` → `/api/index`
  - `/health` → `/api/index`
  - Semua path lain → `/index.html` (SPA fallback)
- **Security Headers:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Strict-Transport-Security`.

---

## Langkah 1 — Generate 2 Secret Produksi (Fail-Closed)

Backend `@sawit/api` menerapkan aturan keamanan *fail-closed*: server menolak berjalan bila `JWT_SECRET` kosong atau kurang dari 32 karakter, dan webhook pembayaran menolak request bila `BILLING_WEBHOOK_SECRET` belum disetel (`>= 32` karakter).

Jalankan di PowerShell lokal untuk membuat **2 secret acak 64 karakter hex yang berbeda** (jangan gunakan secret dev lokal):

```powershell
# 1. Secret untuk JWT_SECRET
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"

# 2. Secret untuk BILLING_WEBHOOK_SECRET
node -e "console.log('BILLING_WEBHOOK_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

Simpan hasil keduanya untuk dimasukkan ke Vercel pada Langkah 3.

---

## Langkah 2 — Sinkronkan Branch `production` (Bersih Tanpa Docs & File Sampah)

Repository ini memisahkan branch pengembangan (`main`) dan branch rilis (`production`) yang bersih dari `docs/`, `*.md`, dan file sampah (`*.db`, `*.log`, `*.dump`, dll.):

1. Pastikan seluruh perubahan terbaru sudah di-commit dan di-push ke branch **`main`**, serta GitHub Actions CI (`.github/workflows/ci.yml`) berstatus hijau.
2. Buka repository GitHub Anda → klik tab **`Actions`**.
3. Di sidebar kiri, pilih workflow **`Release ke Production (Tanpa Docs & Sampah)`**.
4. Klik tombol **`Run workflow`** → pastikan `source_branch` terisi `main` → klik **`Run workflow`**.
5. Tunggu hingga selesai (centang hijau). Branch **`production`** kini siap dijadikan target deploy produksi di Vercel.

> **Penting:** Jangan merge `main` langsung ke `production` melalui `git merge` biasa atau PR yang membawa folder `docs/` / file `*.md` karena `.github/workflows/production-guard.yml` akan menolaknya secara otomatis.

---

## Langkah 3 — Import Repository & Deploy Pertama di Vercel Dashboard

1. Login ke **Vercel Dashboard** (`https://vercel.com/dashboard`) menggunakan akun **GitHub**.
2. Di halaman Overview, klik tombol **`Add New...`** (kanan atas) → pilih **`Project`**.
3. Pada layar **Import Git Repository**:
   - Pilih akun/organisasi GitHub tempat repository berada. *(Jika repository belum muncul, klik **Adjust GitHub App Permissions** lalu beri akses ke repository SakuSawit.)*
   - Cari repository Anda lalu klik tombol **`Import`**.
4. Pada layar **Configure Project**, periksa pengaturan berikut:
   - **Project Name:** `sakusawit` *(akan menjadi domain default `https://sakusawit.vercel.app` jika tersedia)*
   - **Application / Framework Preset:** pastikan **`Other`** *(jika Vercel otomatis mendeteksi **`Services`** sehingga tombol Deploy tidak muncul, ganti dropdown ke **`Other`** dan abaikan peringatan kuning "Possible configuration mismatch" karena konfigurasi sudah di `vercel.json`)*
   - **Root Directory:** biarkan **`./`** *(jangan ubah ke `apps/web` karena backend API ikut di-build dari root monorepo)*
   - **Build and Output Settings:** biarkan **default / OFF** *(semua sudah didefinisikan di `vercel.json`)*
5. Klik bagian **`Environment Variables`** untuk membukanya, lalu masukkan variabel berikut satu per satu (pastikan centang environment **Production** — dan **Preview** jika ingin Preview Deployment juga aktif):

   | Key (Name) | Value | Wajib? | Catatan |
   | :--- | :--- | :---: | :--- |
   | `DATABASE_URL` | `postgresql://neondb_owner:<PASS>@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true&connect_timeout=15` | **Ya** | URL **Pooled (`-pooler`)** dari Neon + `connect_timeout=15` agar aman saat Neon *auto-wake*. |
   | `DIRECT_URL` | `postgresql://neondb_owner:<PASS>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&connect_timeout=15` | **Ya** | URL **Direct (tanpa `-pooler`)** dari Neon. |
   | `JWT_SECRET` | *(64 karakter hex #1 dari Langkah 1)* | **Ya** | Minimal 32 karakter; fail-closed jika kosong. |
   | `JWT_EXPIRES_IN` | `30d` | Opsional | Masa berlaku access token (default `30d`). |
   | `BILLING_WEBHOOK_SECRET` | *(64 karakter hex #2 dari Langkah 1)* | **Ya** (bila billing aktif) | Minimal 32 karakter untuk verifikasi HMAC webhook `/api/v1/billing/webhook`. |
   | `CORS_ORIGINS` | `capacitor://localhost,http://localhost` | Opsional* | Pisahkan dengan koma jika menambah custom domain (mis. `https://sakusawit.id,capacitor://localhost,http://localhost`). |

   > **Catatan `NODE_ENV`:** **Jangan** tambahkan `NODE_ENV=production` secara manual di Environment Variables Vercel. Vercel sudah otomatis menyetel `NODE_ENV=production` saat runtime; menyetelnya manual membuat `npm ci` melewatkan `devDependencies` (`@types/express`, `vite`, dll.) saat build.
   > *Domain otomatis Vercel (`VERCEL_URL` & `VERCEL_PROJECT_PRODUCTION_URL`) sudah otomatis masuk daftar allowlist CORS di `apps/api/src/bootstrap.ts`.*

6. Klik tombol **`Deploy`**.
7. Tunggu proses build selesai (~1–3 menit). Pastikan pada **Build Logs** terlihat urutan:
   - `npm run build -w @sawit/shared`
   - `npm run db:pg:generate -w @sawit/api`
   - `npm run build -w @sawit/api`
   - `npm run build -w @sawit/web`
   - Deployment status **`Ready`**.

---

## Langkah 4 — Arahkan Production Branch Vercel ke `production`

Secara default, Vercel melacak branch `main` sebagai Production Branch. Agar Vercel hanya men-deploy rilis bersih dari branch `production`:

1. Buka project `sakusawit` di **Vercel Dashboard**.
2. Klik tab **`Settings`** di menu navigasi atas.
3. Di sidebar kiri:
   - Pilih **`Environments`** → klik **`Production`** → pada bagian **Branch Tracking**, ubah branch menjadi **`production`** → klik **`Save`**.
   - *(Pada tampilan dashboard lama: pilih **`Git`** di sidebar kiri → bagian **Production Branch** → ubah ke **`production`** → klik **`Save`**.)*
4. Setelah disimpan, buka tab **`Deployments`** → pastikan deployment terbaru dari branch `production` berstatus **`Production`** (atau picu 1 kali dari workflow **Release ke Production** di GitHub Actions).

**Alur rilis pembaruan di masa depan:**
- Push harian ke `main` → hanya menghasilkan **Preview Deployment** (tidak mengganggu produksi).
- Saat siap rilis → jalankan GitHub Actions **Release ke Production (Tanpa Docs & Sampah)** → Vercel otomatis build & deploy **Production** dari branch `production`.

---

## Langkah 5 — (Opsional) Pasang Custom Domain & HTTPS

Jika Anda memiliki domain sendiri (misalnya `sakusawit.id` atau `app.sakusawit.id`):

1. Buka project di Vercel Dashboard → tab **`Settings`** → menu **`Domains`**.
2. Klik **`Add Domain`**, masukkan domain Anda (misal `sakusawit.id`), lalu klik **`Add`**.
3. Ikuti petunjuk DNS yang ditampilkan Vercel di penyedia domain Anda (biasanya `A` record ke IP Vercel atau `CNAME` ke `cname.vercel-dns.com`).
4. Tunggu status SSL/TLS berubah menjadi **`Valid Configuration`** (HTTPS otomatis dari Let's Encrypt).
5. Tambahkan domain baru ke Environment Variable `CORS_ORIGINS` di **Settings → Environment Variables** (contoh: `https://sakusawit.id,https://www.sakusawit.id,capacitor://localhost,http://localhost`), lalu **Redeploy** agar perubahan env berlaku.

---

## Langkah 6 — Verifikasi Produksi (Smoke Test Lengkap)

Ganti `<DOMAIN-VERCEL>` dengan domain produksi Anda (misal `sakusawit.vercel.app`):

### 1. Cek Health Check API
```powershell
Invoke-RestMethod "https://<DOMAIN-VERCEL>/health"
```
**Hasil wajib:**
```json
{ "status": "ok", "service": "saku-api" }
```

### 2. Cek Koneksi API → Neon PostgreSQL (Harga TBS Publik)
```powershell
Invoke-RestMethod "https://<DOMAIN-VERCEL>/api/v1/public/price-references"
```
**Hasil wajib:** JSON berisi 5 referensi harga TBS publik dari Neon.

### 3. Cek Security Headers Produksi
```powershell
(Invoke-WebRequest "https://<DOMAIN-VERCEL>/health" -UseBasicParsing).Headers | Format-Table
```
Pastikan header berikut hadir:
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`

### 4. Uji Fitur Langsung di Browser (HP & Desktop)
- Buka `https://<DOMAIN-VERCEL>/` → pastikan Landing Page dan Kalkulator TBS berjalan tanpa error di Console.
- Uji **Daftar akun baru** → buat kebun → catat panen → muat ulang halaman → pastikan data tersimpan di Neon dan indikator sinkronisasi berwarna hijau.
- Buka **Akun & Pengaturan**:
  - Uji **Simpan Profil** (`PUT /api/v1/settings/profile`).
  - Uji **Ganti Kata Sandi** (`PUT /api/v1/settings/password`) lalu login ulang dengan kata sandi baru.
- Uji **Mode Offline** (DevTools → Network → Offline) → catat panen/pengeluaran → nyalakan koneksi kembali → pastikan Delta Sync otomatis mengunggah data tertunda tanpa duplikasi.

---

## Langkah 7 — (Opsional) Hubungkan Build Android `.apk` ke Vercel

1. Buka repository GitHub Anda → **Settings → Secrets and variables → Actions → tab Variables**.
2. Klik **New repository variable**:
   - **Name:** `VITE_API_BASE_URL`
   - **Value:** `https://<DOMAIN-VERCEL>/api/v1`
3. Pastikan `CORS_ORIGINS` di Vercel sudah mencakup `capacitor://localhost,http://localhost`.
4. Buka tab **Actions** → pilih **`Build Android APK (Capacitor)`** → klik **`Run workflow`** → unduh artifact **`sakusawit-android-apk`**.

---

## Troubleshooting Vercel

| Gejala / Error | Penyebab | Solusi |
| :--- | :--- | :--- |
| `500 FUNCTION_INVOCATION_FAILED` pada `/api/*` atau `/health` | `JWT_SECRET` belum diisi / `< 32` karakter, atau `DATABASE_URL` Neon salah. | Buka **Project → Logs** (Runtime Logs) di Vercel Dashboard untuk melihat pesan error exact, perbaiki di **Settings → Environment Variables**, lalu **Redeploy**. |
| Perubahan Environment Variable tidak berefek | Vercel hanya menyuntikkan env baru pada deployment berikutnya. | Buka tab **Deployments** → klik menu `...` pada deployment terbaru → pilih **`Redeploy`** (tanpa *existing Build Cache* bila perlu). |
| Error Prisma `Query engine binary for rhel-openssl-3.0.x not found` | Build command di-override manual di Vercel Settings sehingga `db:pg:generate` terlewati. | Di **Settings → Build & Development Settings**, matikan semua Override agar Vercel memakai `buildCommand` resmi dari `vercel.json`. |
| `Origin tidak diizinkan oleh kebijakan CORS` di Custom Domain atau APK | Domain/origin belum terdaftar di `CORS_ORIGINS`. | Tambahkan origin persis (tanpa slash akhir) ke `CORS_ORIGINS` di Vercel Environment Variables, lalu **Redeploy**. |
| `404 NOT_FOUND` saat refresh halaman di `/reports` atau `/transactions` | Root Directory keliru disetel atau `vercel.json` tidak terbaca. | Pastikan **Root Directory** = `./` dan file `vercel.json` ada di root branch yang di-deploy. |
