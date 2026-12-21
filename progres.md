# Progres Pengembangan — SawitKalkulator

- **Terakhir Diperbarui:** 2026-12-21
- **Arsitektur Resmi (ADR-002 — Locked):** Full-Stack TypeScript Monorepo (`npm workspaces`): **NestJS 11 + Prisma 6 + `@sawit/shared` (`decimal.js` + `zod`) + React 19 Local-First SPA (`Dexie.js` IndexedDB) + Capacitor 7 Android (`.apk` & PWA)**
- **Branch Aktif:** `feat/db-postgresql-migrations` (sinkron dengan `origin/feat/db-postgresql-migrations`, dibangun di atas `main`)
- **Status Fase:** **Fase 1 — SELESAI (100%)** | **Fase 2 — Branch 6 (`feat/db-postgresql-migrations`) SELESAI & TERVERIFIKASI LIVE di Supabase Cloud (siap PR & merge ke `main`)**

---

## 1. Ringkasan Pekerjaan Saat Ini (Selesai & Terverifikasi)

Seluruh fondasi aplikasi publik, backend multi-tenant, database offline lokal, sinkronisasi dua arah, proyek Android `.apk`, pipeline CI, serta migrasi produksi Supabase PostgreSQL 17 + RLS deny-all sudah selesai dibangun dan diverifikasi tanpa error:

### A. Dokumentasi & Kontrak Proyek (`Branch 1: docs/core-project-docs`) — SELESAI
- [x] `README.md` & `AGENTS.md` (aturan workspace root yang disetujui melalui `/learn`, termasuk aturan commit/PR Bahasa Indonesia dan isolasi akun `supabase_mcp`).
- [x] `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/TASKS.md`, `docs/AGENTS.md`.
- [x] Penyelarasan spesifikasi & rencana pada `docs/superpowers/specs/` dan `docs/superpowers/plans/`.

### B. Paket Domain Tunggal `@sawit/shared` (`Branch 2: feat/shared-domain-engine`) — SELESAI
- [x] Kalkulator TBS presisi exact `decimal.js` (`ROUND_HALF_UP`) untuk Bruto, Tara, Sortasi %, Netto, Pendapatan Kotor, Biaya Panen (`per_kg`, `per_bunch`, `flat`), Kasbon/Potongan Lain, BJR, Harga Efektif/kg, dan HPP/kg.
- [x] Formatter Rupiah/kg/tanggal Indonesia, generator Nota WhatsApp, 13 kategori default kebun sawit, dan skema validasi Zod ketat.
- [x] Terverifikasi **8/8 unit tests PASS**.

### C. Backend Multi-Tenant & Delta Sync `@sawit/api` (`Branch 3: feat/nestjs-prisma-api-and-sync`) — SELESAI
- [x] Skema Prisma 6 multi-tenant (`users`, `workspaces`, `workspace_members`, `estates`, `tbs_price_references`, `harvest_records`, `transaction_categories`, `transactions`, `audit_logs`) dengan `BigInt` Rupiah, `Decimal` berat/luas, `clientUuid` unik per workspace, `idempotencyKey`, dan `deletedAt` (`SoftDeletes`).
- [x] Autentikasi JWT (`HS256` pinned, fail-closed `JWT_SECRET >= 32 chars`) + `node:crypto` `scrypt` (`timingSafeEqual`), Helmet security headers, CORS allowlist, dan Throttler rate limiting.
- [x] Endpoint lengkap `/api/v1/*`: public price references, auth, estates CRUD, atomic harvest recording (server-side recalculation + immutable `pricePerKgSnapshot`), transactions CRUD, laporan Laba/Rugi & HPP/kg, ekspor CSV aman formula-injection, dan kontrol privasi UU PDP No. 27/2022 (ekspor JSON & hapus akun permanen).
- [x] Mesin **Delta Sync** (`POST /api/v1/sync/push` & `GET /api/v1/sync/pull?since=...`) termasuk tombstone `deletedAt` dan deduplikasi otomatis `Kebun Utama` + harga panen pribadi saat migrasi tamu ke cloud (`2da4e1f`).
- [x] Terverifikasi **8/8 E2E Supertest & security suites PASS**.

### D. Frontend Local-First SPA & Capacitor Android `@sawit/web` (`Branch 4: feat/react-localfirst-dexie-capacitor`) — SELESAI
- [x] 7 halaman mobile-first responsif (`Calculator`, `Transactions`, `Estates`, `Reports`, `Settings`, `Login`, `Register`) dengan zero horizontal overflow pada `375px`, `768px`, dan `1440px` (`0` console error).
- [x] Database lokal **Dexie.js (IndexedDB)** + mesin laporan HPP lokal sehingga seluruh menu berjalan **100% offline**, termasuk mode tamu lokal yang otomatis ter-backup saat pengguna mendaftar/masuk.
- [x] Integrasi **Capacitor 7 Android** (`apps/web/android/`) dengan 3 plugin native (`@capacitor/network`, `@capacitor/preferences`, `@capacitor/share`) serta PWA (`manifest.webmanifest` + `sw.js`).

### E. Otomasi CI, Build Android `.apk` & Arsip Branch Fase 1 (`Branch 5: ci/github-actions-test-and-apk`) — SELESAI
- [x] `.github/workflows/ci.yml` — otomatis menjalankan `npm run test`, `npm run typecheck`, dan `npm run build`.
- [x] `.github/workflows/android-apk.yml` — otomatis membangun artifact `.apk` Android di GitHub Actions tanpa perlu Android Studio lokal.
- [x] Seluruh 5 branch Fase 1 telah direkonstruksi bertingkat di atas `b12530b` dengan paritas tree 100% terhadap `main` (`69c1002`) dan sudah di-push ke `origin` (`docs/core-project-docs`, `feat/shared-domain-engine`, `feat/nestjs-prisma-api-and-sync`, `feat/react-localfirst-dexie-capacitor`, `ci/github-actions-test-and-apk`).

### F. Migrasi Produksi Supabase PostgreSQL 17 & RLS Deny-All (`Branch 6: feat/db-postgresql-migrations`) — SELESAI & LIVE
- [x] Skema produksi `apps/api/prisma/schema.postgresql.prisma` (`DATABASE_URL` pooler port `6543` + `DIRECT_URL` port `5432`, `TIMESTAMPTZ(6)`, `BIGINT`, `DECIMAL(10,2)`, seluruh indeks FK) + sinkronisasi indeks FK ke `apps/api/prisma/schema.prisma`.
- [x] 2 migrasi SQL resmi (`20261221000001_init_sawit_postgresql` & `20261221000002_enable_supabase_rls_deny_all`), `docker-compose.yml` PostgreSQL 17 lokal, skrip backup `apps/api/scripts/backup-postgres.ps1`, skrip verifikasi `apps/api/scripts/verify-supabase-rls.ts`, dan 5 contract test (`apps/api/test/postgres-schema.test.ts`).
- [x] Terdeploy & terverifikasi **live** pada proyek Supabase `sawitkalkulator` (`oadfundrqshszlrayqvf`, pooler `aws-0-eu-west-3.pooler.supabase.com`, akun `firmanfarelrichardo@gmail.com`): 2 migrasi status `up to date`, 5 referensi harga TBS publik ter-seed, dan `npm run db:pg:verify-rls` **LULUS 100%** (9/9 tabel aktif RLS, 0 akses `anon`/`authenticated`).
- [x] Aturan isolasi `supabase_mcp` (dikelola eksklusif via Prisma CLI + `apps/api/.env`) terdokumentasi di `AGENTS.md`, `docs/DATABASE.md`, dan `apps/api/.env.example`; branch sudah di-push ke `origin/feat/db-postgresql-migrations`.

### Status Verifikasi Terakhir
| Pemeriksaan | Hasil |
| :--- | :--- |
| `npm run test` (`@sawit/shared` + `@sawit/api` E2E + Postgres/RLS contract) | **21/21 passed (0 failures)** |
| `npm run typecheck` | **Exit 0 (0 errors)** |
| `npm run build` | **Exit 0** |
| `npm run db:pg:validate` & `prisma migrate status` (Supabase live) | **Valid & 2/2 migrations up to date** |
| `npm run db:pg:verify-rls` (Supabase `oadfundrqshszlrayqvf`) | **LULUS 100% (9/9 tabel RLS aktif, 0 akses `anon`/`authenticated`, 5 harga publik)** |
| `npm run cap:sync` | **Exit 0 (Android assets & 3 plugins synced)** |
| Audit Browser Live Playwright (`375px`, `768px`, `1440px`) | **0 console errors, zero horizontal overflow** |

---

## 2. Apa yang Dilakukan Selanjutnya (TO-DO — Prioritas Terurut)

### Langkah Operasional Segera (Finalisasi Branch 6 & Uji End-to-End Live)
- [ ] **Buat Pull Request (Bahasa Indonesia) & merge `feat/db-postgresql-migrations` -> `main`** setelah memastikan CI `.github/workflows/ci.yml` hijau pada PR (jangan hapus branch fitur bila masih digunakan sebagai referensi/staging).
- [ ] **Smoke test full-stack lokal terhadap Supabase live (`oadfundrqshszlrayqvf`):** jalankan `npm run dev` (dengan client Postgres aktif dari `npm run db:pg:generate`), uji register/login, catat panen, buku kas, dan delta sync masuk ke tabel PostgreSQL produksi.
- [ ] **Picu build `.apk` perdana di GitHub Actions** melalui tab **Actions -> Build Android APK (Capacitor) -> Run workflow** dan uji instalasi di HP Android fisik (mode pesawat offline penuh -> nyalakan data -> verifikasi sinkronisasi cloud nyata).

### TO-DO Fase 2 — Pekerjaan Fitur & Hardening Berikutnya (Prioritas Terurut)

1. **[Prioritas 1 — Berikutnya] Branch `chore/production-hardening-uupdp` — Hardening Keamanan, Legal Publik & Kesiapan Deploy Produksi**
   - [ ] Tambahkan halaman publik `/privacy-policy` (Kebijakan Privasi sesuai UU PDP No. 27/2022) dan `/terms` (Ketentuan Layanan) berbahasa Indonesia.
   - [ ] Tambahkan mekanisme refresh token / rotasi sesi jangka panjang, HSTS/CSP produksi, konfigurasi domain HTTPS + deployment API/Web ke PaaS, dan jadwal backup database harian (`backup-postgres.ps1` / `pg_dump`).
   - [ ] Audit dependensi produksi (`npm audit --omit=dev`) dan verifikasi tidak ada temuan Critical/High.
2. **[Prioritas 2] Branch `feat/multi-role-foreman-workspace` — Multi-Peran Pemilik & Mandor**
   - [ ] Tambahkan alur undang anggota ke workspace (`owner`, `manager`, `foreman`) dan NestJS `RolesGuard`.
   - [ ] Batasi akses Mandor agar hanya dapat mencatat panen & pengeluaran lapangan tanpa melihat total profit/saldo pemilik atau menghapus kebun/akun (lulus E2E test RBAC `403`).
3. **[Prioritas 3] Branch `feat/field-hardware-bluetooth-receipt` — Cetak Struk Thermal 58mm & Foto Nota**
   - [ ] Tambahkan formatter struk ESC/POS 58mm di `@sawit/shared` dan integrasi printer Bluetooth thermal pada `.apk`.
   - [ ] Tambahkan fitur lampiran foto nota timbang RAM terkompresi (`<=300 KB`, JPEG/WebP) dengan validasi MIME + magic-byte & randomized storage key di backend.
4. **[Prioritas 4] Branch `feat/billing-freemium-tiers` — Monetisasi Paket SaaS (`free` / `pro` / `ram_business`)**
   - [ ] Aktifkan guard kuota fitur paket (`planTier`) dan integrasi pembayaran lokal Indonesia (QRIS / Midtrans / Xendit) dengan verifikasi signature HMAC (`crypto.timingSafeEqual`) & webhook idempotency.
5. **[Prioritas 5] Branch `release/v1.0.0` — Peluncuran Publik v1.0.0**
   - [ ] Siapkan Android release keystore (disimpan aman di GitHub Secrets), tetapkan `versionName = 1.0.0` & `versionCode = 1`, tulis `CHANGELOG.md`, lakukan smoke test penuh Web + PWA + signed `.apk`/`.aab`, lalu buat tag rilis `v1.0.0`.

---

## 3. Perintah Cepat Pengembangan Harian

```powershell
npm run dev              # Jalankan API NestJS (3001) + React SPA (5173)
npm run db:generate      # Generate Prisma Client SQLite (wajib sebelum `npm run test` lokal)
npm run test             # Jalankan seluruh automated test (@sawit/shared + @sawit/api)
npm run typecheck        # Cek strict TypeScript di seluruh workspace
npm run build            # Build produksi seluruh monorepo
npm run db:pg:validate   # Validasi skema produksi PostgreSQL
npm run db:pg:generate   # Generate Prisma Client PostgreSQL (wajib sebelum runtime Supabase)
npm run db:pg:deploy     # Terapkan migrasi resmi ke Supabase PostgreSQL (DIRECT_URL)
npm run db:pg:verify-rls # Verifikasi 9/9 tabel, RLS deny-all & akses anon/authenticated
npm run cap:sync         # Update aset web ke proyek Android Capacitor
```
