# Panduan Setup Database Produksi — Neon PostgreSQL 17 (SAKU / SakuSawit)

Dokumen ini adalah panduan langkah demi langkah **khusus setup Neon PostgreSQL 17** berdasarkan tampilan terbaru **Neon Console** (`https://console.neon.tech`) hingga seluruh **12 tabel**, **RLS default deny-all**, dan **seed data awal** terverifikasi 100% siap dihubungkan ke Vercel.

> **Lanjutan setelah selesai file ini:** lanjutkan ke [`docs/setup-vercel.md`](./setup-vercel.md) untuk deploy Web SPA + NestJS API Serverless ke Vercel.

---

## Prasyarat

- Akun **Neon** gratis di `https://console.neon.tech` (bisa daftar dengan GitHub/Google/Email, tanpa kartu kredit).
- **Node.js 22+** dan **npm** terpasang di komputer lokal.
- Repository `sakusawit` sudah ter-install (`npm ci` / `npm install`).

---

## Langkah 1 — Buat Project Baru di Neon Console (`Create project`)

1. Login ke **Neon Console** (`https://console.neon.tech`).
2. Klik tombol **New Project** (atau **Create project**).
3. Pada formulir **Create project**, isi persis seperti konfigurasi berikut:

   - **Project name:** `sakusawit`
   - **Region:** pilih **`AWS Asia Pacific 1 (Singapore)`** (`ap-southeast-1`) agar latensi untuk pengguna di Indonesia paling rendah.

4. Pada bagian **Services** (daftar toggle layanan di bawah Region), atur sebagai berikut:

   | Service di Neon Console | Status untuk SakuSawit | Alasan Teknis |
   | :--- | :---: | :--- |
   | **Postgres database** (*Serverless Postgres with branching.*) | **ON (Aktif — Hijau)** | Database utama PostgreSQL. Klik panah bawah (`v`) di sisi kanan baris ini dan pastikan versi **PostgreSQL 17** dipilih. |
   | **Object storage** (*Buckets for files and media.*) | **OFF (Nonaktif)** | SakuSawit sudah menyimpan lampiran foto nota terkompresi (`<=300 KB`) langsung di tabel `receipt_attachments` PostgreSQL. Matikan agar tidak membuka bucket yang tidak terpakai. |
   | **Functions** (*Serverless functions next to your data.*) | **OFF (Nonaktif)** | Backend API NestJS berjalan di Vercel Serverless (`api/index.ts`). |
   | **AI gateway** (*One endpoint for many AI models.*) | **OFF (Nonaktif)** | Tidak digunakan oleh SakuSawit. |
   | **Realtime** (*Live query results that update as your data changes.*) | **OFF (Nonaktif)** | SakuSawit menggunakan Delta Sync offline-first (`/api/v1/sync/push` & `/pull`). |
   | **Better Auth** (*Ready-to-use authentication for your app.*) | **OFF (Nonaktif)** | SakuSawit sudah memiliki autentikasi bawaan NestJS (**JWT `HS256` + `scrypt` + Refresh Token Rotation**). |

5. Gulir ke bawah lalu klik **Create** / **Create project**. Tunggu beberapa detik sampai dashboard project `sakusawit` terbuka.

---

## Langkah 2 — Ambil 2 Connection String (`DATABASE_URL` & `DIRECT_URL`)

Prisma pada arsitektur serverless Vercel membutuhkan **2 jenis URL koneksi** dari project Neon yang sama:
- **`DATABASE_URL` (Pooled — berakhiran `-pooler`)** → digunakan oleh **Prisma Client** saat aplikasi berjalan di Vercel/NestJS agar aman dari batas koneksi serverless.
- **`DIRECT_URL` (Direct / Unpooled — tanpa `-pooler`)** → digunakan khusus oleh **Prisma Migrate** (`db:pg:deploy`) dan **backup `pg_dump`**.

**Langkah mengambil kedua URL di Neon Console:**

1. Di dalam dashboard project `sakusawit`, klik tombol **`Connect`** di bilah atas untuk membuka modal **`Connect to your branch`**.
2. Pastikan pilihan di modal mengarah ke:
   - **Branch:** `production` *(branch bawaan Neon terbaru; atau `main` bila Anda menamainya demikian)*
   - **Tab layanan:** **`Postgres database`**
   - **Compute:** `Primary (Active)`
   - **Database:** `neondb`
   - **Role:** `neondb_owner`
3. Pada dropdown format snippet (default `psql`), pilih **`psql`** atau **`Prisma`**, lalu pastikan tab **`connection string`** aktif:

   - **A. Salin `DATABASE_URL` (Pooled):**
     1. Pastikan toggle **`Connection pooling`** dalam posisi **ON (Aktif)**.
     2. Perhatikan hostname memiliki akhiran **`-pooler`** (contoh: `ep-xxxx-pooler.ap-southeast-1.aws.neon.tech`).
     3. Salin string koneksi tersebut dan pastikan parameter akhirnya memuat `?sslmode=require&pgbouncer=true&connect_timeout=15` (`connect_timeout=15` sangat penting agar Prisma tidak timeout 5 detik saat Neon *auto-wake*):
        ```text
        postgresql://neondb_owner:<PASSWORD>@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true&connect_timeout=15
        ```

   - **B. Salin `DIRECT_URL` (Direct / Unpooled):**
     1. Matikan toggle **`Connection pooling`** ke posisi **OFF**.
     2. Perhatikan hostname **TIDAK** memiliki `-pooler` (contoh: `ep-xxxx.ap-southeast-1.aws.neon.tech`).
     3. Salin string koneksi tersebut dan pastikan parameter akhirnya memuat `?sslmode=require&connect_timeout=15`:
        ```text
        postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&connect_timeout=15
        ```

> **Catatan Parameter `channel_binding=require`:** Neon Console terbaru sering menambahkan `&channel_binding=require` di akhir URL. Jika Prisma CLI di Windows/CI mengalami error autentikasi SSL, cukup hapus `&channel_binding=require` sehingga formatnya menjadi tepat `?sslmode=require&pgbouncer=true` (untuk `DATABASE_URL`) dan `?sslmode=require` (untuk `DIRECT_URL`).

> **Aturan Keamanan:** Jangan pernah commit password database atau file `apps/api/.env` ke Git.

---

## Langkah 3 — Masukkan Sementara URL Neon ke `apps/api/.env` Lokal

Untuk menjalankan migrasi SQL, seed awal, dan verifikasi RLS dari laptop ke Neon:

1. Pastikan file `apps/api/.env` sudah ada (bila belum, salin dari template):
   ```powershell
   Copy-Item apps\api\.env.example apps\api\.env
   ```
2. Buka `apps/api/.env`, beri komentar (`#`) pada baris SQLite lokal, lalu tempelkan `DATABASE_URL` dan `DIRECT_URL` Neon dari Langkah 2:
   ```env
   # DATABASE_URL="file:./dev.db"

   DATABASE_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true"
   DIRECT_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"

   JWT_SECRET="replace-with-at-least-32-character-random-secret"
   JWT_EXPIRES_IN="30d"
   PORT=3001
   CORS_ORIGINS="http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost,http://localhost"
   ```
3. **Penting di Windows:** Jika terminal `npm run dev` sedang berjalan, hentikan dulu (`Ctrl+C`) sebelum menjalankan perintah Prisma di Langkah 4 agar tidak terjadi error `EPERM` lock pada file `query_engine-windows.dll.node`.

---

## Langkah 4 — Validasi Skema, Migrasi 12 Tabel, Seed & Verifikasi RLS

Jalankan urutan perintah berikut dari root folder proyek di PowerShell:

```powershell
# 1. Build paket domain tunggal @sawit/shared
npm run build -w @sawit/shared

# 2. Validasi skema PostgreSQL produksi (prisma/schema.postgresql.prisma)
npm run db:pg:validate

# 3. Generate Prisma Client untuk PostgreSQL
npm run db:pg:generate

# 4. Terapkan 5 file migrasi SQL resmi ke Neon (menggunakan DIRECT_URL)
npm run db:pg:deploy

# 5. Isi 5 referensi harga TBS publik bawaan
npm run db:seed

# 6. Verifikasi 12/12 tabel ada, RLS aktif (deny-all), dan data publik tersimpan
npm run db:pg:verify-rls
```

### Output Sukses yang Wajib Muncul

Pada langkah terakhir (`npm run db:pg:verify-rls`), pastikan seluruh **12 tabel** berstatus `[OK]` dan diakhiri pesan lulus:

```text
[OK]   public.users — ada & RLS aktif
[OK]   public.workspaces — ada & RLS aktif
[OK]   public.workspace_members — ada & RLS aktif
[OK]   public.estates — ada & RLS aktif
[OK]   public.tbs_price_references — ada & RLS aktif
[OK]   public.harvest_records — ada & RLS aktif
[OK]   public.transaction_categories — ada & RLS aktif
[OK]   public.transactions — ada & RLS aktif
[OK]   public.audit_logs — ada & RLS aktif
[OK]   public.refresh_tokens — ada & RLS aktif
[OK]   public.receipt_attachments — ada & RLS aktif
[OK]   public.payment_events — ada & RLS aktif
[INFO] Referensi harga TBS publik tersimpan: 5 baris
VERIFIKASI POSTGRESQL + RLS DENY-ALL (NEON): LULUS 100%.
```

### Opsional: Seed Akun Demo (Untuk Uji Langsung di Production / Staging)

Jika Anda ingin mengisi 3 akun demo (`demo@sakusawit.com`, `manager@sakusawit.com`, `mandor@sakusawit.com` dengan kata sandi `password`) beserta 5 kebun, 18 catatan panen, dan 18 transaksi kas:

```powershell
npm run db:seed:demo
```

#### Cara Menghapus & Membersihkan Akun Demo di Masa Depan

Bila pengujian sudah selesai dan Anda ingin membersihkan seluruh data demo tanpa mengganggu akun pengguna nyata maupun 5 referensi harga TBS publik:

- **Cara 1 (CLI 1 perintah — direkomendasikan):**
  ```powershell
  npm run db:clean:demo
  ```
- **Cara 2 (Langsung dari Neon Console → SQL Editor):**
  ```sql
  BEGIN;

  DELETE FROM public.audit_logs
  WHERE actor_user_id IN (
      SELECT id FROM public.users
      WHERE email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com')
  )
  OR workspace_id IN (
      SELECT w.id FROM public.workspaces w
      JOIN public.users u ON u.id = w.owner_user_id
      WHERE u.email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com')
  );

  DELETE FROM public.workspaces
  WHERE owner_user_id IN (
      SELECT id FROM public.users
      WHERE email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com')
  );

  DELETE FROM public.users
  WHERE email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com');

  COMMIT;
  ```
  *(Panduan lengkap juga tersedia di [`AKUN_DEMO.md`](../AKUN_DEMO.md).)*

---

## Langkah 5 — Cek Tabel di Neon Console (Opsional)

1. Kembali ke **Neon Console** → buka project `sakusawit`.
2. Klik menu **Tables** di sidebar kiri → pastikan ke-12 tabel terlihat di schema `public` dan tabel `tbs_price_references` berisi 5 baris referensi publik.
3. Anda juga bisa membuka **SQL Editor** di sidebar kiri untuk memeriksa status migrasi:
   ```sql
   SELECT migration_name, finished_at FROM "_prisma_migrations" ORDER BY started_at;
   ```
   Harus terlihat **5 migrasi** yang sudah selesai (`finished_at` tidak NULL).

---

## Langkah 6 — Mode Pengembangan di `apps/api/.env` (Neon Langsung vs SQLite Lokal)

Anda memiliki **2 pilihan** untuk file lokal `apps/api/.env` setelah migrasi Neon selesai:

- **Opsi A — Tetap memakai Neon `production` untuk pengembangan (pilihan Anda saat ini):**
  - Biarkan `DATABASE_URL` dan `DIRECT_URL` Neon aktif di `apps/api/.env`.
  - Setiap perubahan dari `npm run dev` langsung tersimpan ke Neon `production`.
  - **Tenang soal automated test:** menjalankan `npm run test` tetap **100% aman dan tidak menyentuh Neon** karena E2E test memakai file SQLite sementara `apps/api/prisma/test-e2e.db`, lalu saat Anda menjalankan `npm run dev` lagi, `apps/api/scripts/ensure-prisma-client.cjs` otomatis menyinkronkan Prisma Client kembali ke PostgreSQL.
- **Opsi B — Kembali ke SQLite lokal (offline):**
  - Aktifkan kembali `DATABASE_URL="file:./dev.db"` dan beri komentar (`#`) pada 2 baris Neon di `apps/api/.env`.

---

## Panduan Lengkap Menghapus & Mereset Data/Database Neon Setelah Pengembangan Selesai

> **Checklist Wajib Sebelum Menghapus Data Apa Pun:**
> 1. **Backup terlebih dahulu** jika masih ada data penting (lihat bagian *Backup Berkala Database Neon* di bawah).
> 2. **Logout & bersihkan data lokal browser (IndexedDB):** karena SakuSawit bersifat *offline-first* (Dexie IndexedDB + Delta Sync), setelah mereset database Neon, buka browser Anda → **Logout** atau **DevTools (`F12`) → Application → Storage → Clear site data** agar data percobaan di browser tidak tersisa atau tertumpuk di perangkat lokal.

Pilih **1 dari 4 level pembersihan** di bawah sesuai kebutuhan Anda saat pengembangan selesai:

---

### Level 1 — Hapus Akun Demo Saja (Akun Nyata & Harga Publik Tetap Aman)

Gunakan jika Anda hanya ingin menghapus 3 akun demo (`demo@sakusawit.com`, `manager@sakusawit.com`, `mandor@sakusawit.com`) beserta workspace **Kebun Sawit Berkah**:

```powershell
npm run db:clean:demo
```
*(Atau jalankan SQL pada bagian **Cara Menghapus & Membersihkan Akun Demo** di atas melalui Neon Console → SQL Editor.)*

---

### Level 2 — Hapus Akun Testing Tertentu Saja (Selective Delete)

Gunakan jika selama pengembangan Anda mendaftar beberapa email uji coba (misal `test1@gmail.com`, `uji@example.com`) dan ingin menghapus akun-akun tersebut saja.

Buka **Neon Console → project `sakusawit` → branch `production` → SQL Editor**, ganti daftar email di bawah, lalu klik **Run**:

```sql
BEGIN;

DELETE FROM public.audit_logs
WHERE actor_user_id IN (
    SELECT id FROM public.users
    WHERE email IN ('test1@gmail.com', 'uji@example.com')
)
OR workspace_id IN (
    SELECT w.id FROM public.workspaces w
    JOIN public.users u ON u.id = w.owner_user_id
    WHERE u.email IN ('test1@gmail.com', 'uji@example.com')
);

-- Menghapus workspace otomatis cascade ke estates, harvests, transactions,
-- categories, personal price references, refresh_tokens, attachments, payment_events.
DELETE FROM public.workspaces
WHERE owner_user_id IN (
    SELECT id FROM public.users
    WHERE email IN ('test1@gmail.com', 'uji@example.com')
);

DELETE FROM public.users
WHERE email IN ('test1@gmail.com', 'uji@example.com');

COMMIT;
```

---

### Level 3 — Bersihkan SEMUA Data Uji Coba & Mulai Fresh Production (Skema & RLS Tetap Utuh)

Gunakan saat pengembangan selesai dan Anda ingin **mengosongkan seluruh akun, kebun, panen, transaksi, log, dan mereset nomor ID ke `1`**, sementara **12 tabel, seluruh migrasi, RLS deny-all, dan 5 referensi harga TBS publik tetap utuh**.

1. Buka **Neon Console → `sakusawit` → branch `production` → SQL Editor**, lalu jalankan:
   ```sql
   BEGIN;

   TRUNCATE TABLE
       public.audit_logs,
       public.payment_events,
       public.receipt_attachments,
       public.refresh_tokens,
       public.transactions,
       public.harvest_records,
       public.transaction_categories,
       public.estates,
       public.workspace_members,
       public.workspaces,
       public.users
   RESTART IDENTITY CASCADE;

   -- Hapus hanya harga pribadi; 5 referensi harga TBS publik (workspace_id IS NULL) dipertahankan
   DELETE FROM public.tbs_price_references
   WHERE workspace_id IS NOT NULL;

   COMMIT;
   ```
2. Pastikan 5 referensi harga publik tetap mutakhir dan verifikasi RLS dari PowerShell lokal:
   ```powershell
   npm run db:seed
   npm run db:pg:verify-rls
   ```
3. Cek kembali di **Neon SQL Editor** bahwa tabel `users` sudah `0` baris dan `tbs_price_references` berisi tepat `5` baris publik:
   ```sql
   SELECT
       (SELECT COUNT(*) FROM public.users) AS total_users,
       (SELECT COUNT(*) FROM public.workspaces) AS total_workspaces,
       (SELECT COUNT(*) FROM public.harvest_records) AS total_harvests,
       (SELECT COUNT(*) FROM public.transactions) AS total_transactions,
       (SELECT COUNT(*) FROM public.tbs_price_references WHERE workspace_id IS NULL) AS public_prices;
   ```

---

### Level 4 — Reset Total Skema & Tabel (Bila Ada Perubahan Struktur/Kolom/Tabel Saat Pengembangan)

Gunakan jika selama pengembangan sempat ada perubahan struktur tabel, kolom uji coba, atau drift skema yang ingin dibersihkan 100% dan dibangun ulang dari 5 migrasi resmi.

#### Opsi 4A — Reset via Neon SQL Editor + Deploy Ulang Migrasi Resmi (Paling Bersih)
1. Buka **Neon Console → `sakusawit` → branch `production` → SQL Editor**, lalu hapus dan buat ulang schema `public`:
   ```sql
   DROP SCHEMA public CASCADE;
   CREATE SCHEMA public;
   GRANT ALL ON SCHEMA public TO neondb_owner;
   GRANT ALL ON SCHEMA public TO public;
   ```
2. Dari PowerShell lokal (dengan `apps/api/.env` mengarah ke Neon), bangun ulang seluruh tabel, RLS deny-all, dan seed publik:
   ```powershell
   npm run db:pg:deploy
   npm run db:seed
   npm run db:pg:verify-rls
   ```
3. Pastikan hasil akhir `db:pg:verify-rls` kembali menampilkan **12/12 tabel `[OK]` & `LULUS 100%`**.

#### Opsi 4B — Reset 1 Perintah via Prisma CLI (Alternatif)
> **Peringatan:** Perintah ini menghapus **seluruh** data & tabel di `neondb` secara permanen tanpa bisa dibatalkan.

```powershell
Set-Location apps\api
npx prisma migrate reset --schema=prisma/schema.postgresql.prisma --skip-seed
Set-Location ..\..
npm run db:seed
npm run db:pg:verify-rls
```

#### Opsi 4C — Kembali ke Titik Waktu Sebelumnya (Neon Instant Restore / Point-in-Time)
Jika Anda ingin mengembalikan database ke waktu tepat sebelum sesi uji coba dimulai (misal 1 jam lalu) tanpa menjalankan SQL apa pun:
1. Buka **Neon Console → project `sakusawit` → menu `Restore`** di sidebar kiri.
2. Pilih branch **`production`** → pilih tanggal & jam sebelum perubahan pengembangan terjadi.
3. Klik **`Restore`** (Neon otomatis menyimpan backup branch lama jika Anda mencentang opsi backup).

#### Opsi 4D — Hapus Project Neon Sepenuhnya
Jika ingin menghapus seluruh database & project dari akun Neon:
1. Buka **Neon Console → project `sakusawit` → `Settings` → `General`**.
2. Gulir ke bagian **Delete project** → ketik nama project `sakusawit` → konfirmasi hapus.
3. *(Ingat untuk juga memperbarui `DATABASE_URL` & `DIRECT_URL` di Vercel bila membuat project Neon baru.)*

---

## Backup Berkala Database Neon

Gunakan skrip backup resmi di `apps/api/scripts/backup-postgres.ps1` (membutuhkan `pg_dump` dari PostgreSQL 17 client tools):

```powershell
$env:DIRECT_URL="postgresql://neondb_owner:<PASSWORD>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
.\apps\api\scripts\backup-postgres.ps1
```

File backup terkompresi akan tersimpan di folder `backups/sakusawit-<TIMESTAMP>.dump` (otomatis diabaikan Git).

---

## Troubleshooting Neon

| Error / Gejala | Penyebab | Solusi |
| :--- | :--- | :--- |
| `Error: P1001 Can't reach database server` | URL salah salin, koneksi internet terputus, atau masih memakai URL Supabase lama yang ter-pause. | Pastikan memakai URL **Neon** terbaru dari tombol **Connect** dan cek apakah host berakhiran `.neon.tech`. |
| `Error: P1012 the URL must start with the protocol file:` | Prisma Client masih versi SQLite saat menjalankan perintah PostgreSQL. | Jalankan `npm run db:pg:generate` (atau pastikan `apps/api/.env` mengarah ke `postgresql://` lalu jalankan ulang perintah). |
| `Prisma migrate deploy` hang atau gagal di PgBouncer | `DIRECT_URL` keliru diisi URL `-pooler`. | Pastikan `DIRECT_URL` memakai URL **unpooled** (hostname **tanpa** `-pooler`). |
| `EPERM: operation not permitted, rename ... query_engine-windows.dll.node` | Server `npm run dev` masih berjalan dan mengunci DLL Prisma di Windows. | Hentikan `npm run dev` (`Ctrl+C`), jalankan ulang `npm run db:pg:generate`, lalu nyalakan lagi bila perlu. |
| Query pertama setelah sepi agak lambat (~0,5–1 detik) | Neon Free Tier melakukan *auto-suspend* setelah 5 menit idle dan *auto-wake* saat request masuk. | Perilaku normal Neon Serverless Free Tier; query berikutnya langsung cepat. |
