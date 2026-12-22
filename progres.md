# Progres Pengembangan — SAKU (Sawit, Analisis, Kas, Untung)

- **Terakhir Diperbarui:** 2026-12-22
- **Arsitektur Resmi (ADR-002 — Locked):** Full-Stack TypeScript Monorepo (`npm workspaces`): **NestJS 11 + Prisma 6 + `@sawit/shared` (`decimal.js` + `zod`) + React 19 Local-First SPA (`Dexie.js` IndexedDB) + Capacitor 7 Android (`.apk` & PWA)**
- **Branch Aktif:** `main` / `release/v1.0.0` (Tag `v1.0.0`)
- **Status Fase:** **Fase 1 — SELESAI (100%)** | **Fase 2 (Branch 6–11) — SELESAI 100% & RILIS `v1.0.0`**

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
- [x] **Buat Pull Request (Bahasa Indonesia) & merge `feat/db-postgresql-migrations` -> `main`** (PR #1 merged `acfc568`, CI hijau).
- [x] **Smoke test full-stack lokal terhadap Supabase live (`oadfundrqshszlrayqvf`):** lulus penuh (`/health`, public prices, register, login, harvest, sync/pull, reports/summary, cleanup account).
- [x] **Picu build `.apk` perdana di GitHub Actions:** perbaikan izin eksekusi `gradlew` & YAML selesai; build Android Debug APK hijau (run `51096773276`). *(Uji instalasi fisik di HP Android dilakukan langsung oleh pemilik perangkat dari artifact GitHub Actions.)*

### TO-DO Fase 2 — Pekerjaan Fitur & Hardening (SELESAI 100%)

1. **[SELESAI] Branch `chore/production-hardening-uupdp` — Hardening Keamanan, Legal Publik & Kesiapan Deploy Produksi**
   - [x] Halaman publik `/privacy-policy` (UU PDP No. 27/2022) dan `/terms` berbahasa Indonesia.
   - [x] Rotasi refresh token dengan *reuse detection* (`refresh_tokens`), HSTS/CSP Helmet produksi, `Dockerfile`, `apps/api/scripts/register-backup-task.ps1`.
   - [x] Audit dependensi produksi (`npm audit --omit=dev`) terdokumentasi.
2. **[SELESAI] Branch `feat/multi-role-foreman-workspace` — Multi-Peran Pemilik & Mandor**
   - [x] Endpoint `/api/v1/members` (`owner`, `manager`, `foreman`), NestJS `RolesGuard`, UI Tim Kebun di `SettingsPage`.
   - [x] E2E test RBAC memastikan Mandor mendapat `403` pada laporan profit, ekspor CSV, pemasukan manual, hapus kebun, undang anggota, dan hapus akun.
3. **[SELESAI] Branch `feat/field-hardware-bluetooth-receipt` — Cetak Struk Thermal 58mm & Foto Nota**
   - [x] Formatter ESC/POS 58mm di `@sawit/shared`, jembatan Web Bluetooth thermal + preview modal di `CalculatorPage`.
   - [x] Kompresi foto client-side (`<=300 KB`) & endpoint `/api/v1/attachments` dengan verifikasi magic-byte JPEG/WebP & randomized storage key.
4. **[SELESAI] Branch `feat/billing-freemium-tiers` — Monetisasi Paket SaaS (`free` / `pro` / `ram_business`)**
   - [x] Guard kuota `planTier` (`maxEstates`, `maxMembers`) & endpoint `/api/v1/billing/*` dengan webhook HMAC-SHA256 (`crypto.timingSafeEqual`), anti-replay 5 menit, dan ledger idempoten (`payment_events`).
5. **[SELESAI] Branch `release/v1.0.0` — Peluncuran Publik v1.0.0**
   - [x] `versionName = "1.0.0"` & `versionCode = 1` di Gradle, `CHANGELOG.md`, `cap:sync`, migrasi live 12/12 tabel RLS deny-all, dan tag rilis `v1.0.0`. *(Release keystore signing ditambahkan ke GitHub Secrets saat distribusi Play Store.)*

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
