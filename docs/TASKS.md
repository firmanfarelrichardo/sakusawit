# Daftar Tugas & Strategi Git Branch — SAKU (Sawit, Analisis, Kas, Untung) (NestJS TypeScript Monorepo)

> **Keputusan Arsitektur Resmi (ADR-002 — Locked):** **NestJS 11 API + Prisma 6 + `@sawit/shared` (Decimal.js + Zod) + React 19 Local-First SPA (Dexie.js) + Capacitor 7 (`.apk` & PWA)**.

Dokumen ini memecah seluruh pekerjaan proyek **SAKU (Sawit, Analisis, Kas, Untung)** ke dalam daftar **Git Branch** sesuai konvensi standar developer (`docs/`, `feat/`, `refactor/`, `test/`, `ci/`, `chore/`, `release/`) lengkap dengan deskripsi, cakupan teknis, status terkini, dan Definition of Done.

---

## 1. Konvensi Branch & Conventional Commits

| Prefix Branch | Tujuan Penggunaan | Contoh |
| :--- | :--- | :--- |
| `main` | Branch produksi stabil — selalu hijau (semua tes & build lulus) | `main` |
| `docs/<topik>` | Penulisan & pembaruan dokumentasi (`PRD`, `ARCHITECTURE`, `DATABASE`, `TASKS`, `AGENTS`) | `docs/core-project-docs` |
| `feat/<fitur>` | Fitur baru (shared engine, NestJS API, Delta Sync, Dexie offline DB, Capacitor APK) | `feat/nestjs-ts-monorepo-core` |
| `refactor/<lingkup>` | Restrukturisasi kode tanpa mengubah perilaku bisnis | `refactor/postgres-production-schema` |
| `fix/<masalah>` | Perbaikan bug disertai regression test TDD | `fix/sync-clock-skew` |
| `ci/<lingkup>` | Otomasi GitHub Actions (Vitest, `tsc`, build Web & signed `.apk`) | `ci/github-actions-test-and-apk` |
| `chore/<lingkup>` | Hardening keamanan OWASP/UU PDP, legal pages, backup, & optimasi | `chore/production-hardening-uupdp` |
| `release/vX.Y.Z` | Pembekuan rilis, changelog, Android `versionCode`, & tagging | `release/v1.0.0` |

**Format Commit & Pull Request Wajib (Bahasa Indonesia):**
- Seluruh pesan **Git commit** (subjek & body) dan **Pull Request** (judul, deskripsi, ringkasan perubahan, dan bukti verifikasi) **WAJIB ditulis dalam Bahasa Indonesia**.
- Format commit: `<type>(<scope>): <ringkasan singkat dalam Bahasa Indonesia>` — contoh: `feat(sync): kirim tombstone soft-delete pada sinkronisasi delta`, `fix(kas): cegah duplikasi transaksi saat sinyal terputus`.
- Istilah teknis/kode baku (`Prisma`, `Dexie`, `/api/v1/...`, nama file) tetap ditulis apa adanya.

---

## 2. Daftar Branch Pekerjaan Lengkap & Deskripsinya

### Fase 1 — Fondasi Monorepo, API, Offline-First SPA & Capacitor Android *(Selesai di `main`)*

#### Branch 1: `docs/core-project-docs` *(Selesai)*
- **Base Branch:** `main`
- **Deskripsi:** Menyusun 5 dokumen sumber kebenaran di `docs/` (`PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `TASKS.md`, `AGENTS.md`) serta menyelaraskan `README.md` dengan keputusan arsitektur ADR-002 (NestJS TypeScript Monorepo).
- **DoD:** Seluruh dokumen konsisten 100%, diagram valid, dan ter-commit.

#### Branch 2: `feat/shared-domain-engine` *(Selesai)*
- **Base Branch:** `main`
- **Deskripsi:** Membangun paket `@sawit/shared` sebagai single source of truth dalam TypeScript: kalkulator TBS exact `decimal.js` (`ROUND_HALF_UP`), kalkulator HPP/kg, generator nota WhatsApp, 13 kategori default sawit, formatter Rupiah/kg, dan skema validasi Zod ketat.
- **DoD:** `npm run test -w @sawit/shared` (8/8 unit tests) & `tsc` lulus 0 error.

#### Branch 3: `feat/nestjs-prisma-api-and-sync` *(Selesai)*
- **Base Branch:** `feat/shared-domain-engine`
- **Deskripsi:** Membangun backend multi-tenant **NestJS 11 + Prisma 6** (`@sawit/api`) lengkap dengan autentikasi JWT `HS256` + `scrypt` (`timingSafeEqual`), fail-closed `JWT_SECRET`, isolasi `workspaceId` anti-IDOR, pencatatan panen atomik (`$transaction`), laporan HPP & CSV formula-safe, **Delta Sync (`/api/v1/sync/push` & `/pull`)** dengan `clientUuid` + `deletedAt`, serta kontrol privasi UU PDP No. 27/2022.
- **DoD:** `npm run test -w @sawit/api` (7/7 E2E Supertest suites) & `tsc` lulus 0 error.

#### Branch 4: `feat/react-localfirst-dexie-capacitor` *(Selesai)*
- **Base Branch:** `feat/nestjs-prisma-api-and-sync`
- **Deskripsi:** Membangun frontend **React 19 + Vite 7 + Tailwind CSS v4 + Dexie.js (IndexedDB) + Capacitor 7** (`@sawit/web`) yang berjalan **100% offline** di seluruh menu (Kalkulator, Buku Kas, Kebun, Laporan HPP), sinkronisasi otomatis dua arah ke NestJS API, integrasi `@capacitor/share` untuk Nota WA native, PWA service worker, serta proyek Android Capacitor (`apps/web/android`).
- **DoD:** `npm run typecheck`, `npm run build`, `npx cap add android`, dan uji browser Playwright mode offline + online sync lulus tanpa error/overflow di `375px`, `768px`, dan `1440px`.

#### Branch 5: `ci/github-actions-test-and-apk` *(Selesai)*
- **Base Branch:** `feat/react-localfirst-dexie-capacitor`
- **Deskripsi:** Menyiapkan pipeline otomatis GitHub Actions di `.github/workflows/ci.yml` (menjalankan `npm run test`, `npm run typecheck`, `npm run build`) dan `.github/workflows/android-apk.yml` (membangun artifact **Android `.apk`** otomatis via JDK 17 + Android SDK + Capacitor + Gradle tanpa membebani laptop lokal).
- **DoD:** Kedua workflow valid secara sintaks dan mendokumentasikan secrets keystore untuk release APK.

---

### Fase 2 — Pengembangan Lanjutan & Skalabilitas SaaS *(Roadmap Berikutnya)*

#### Branch 6: `feat/db-postgresql-migrations` *(Selesai, Terverifikasi Live & Merged ke `main` via PR #1)*
- **Base Branch:** `main`
- **Deskripsi:** Menyiapkan skema produksi **Supabase PostgreSQL 17** (Pola A — proyek `sawitkalkulator`, ref `oadfundrqshszlrayqvf`, pooler `aws-0-eu-west-3.pooler.supabase.com`) di `apps/api/prisma/schema.postgresql.prisma` (`DATABASE_URL` pooler `6543` + `DIRECT_URL` `5432`), 2 migrasi SQL resmi termasuk **RLS default deny-all + REVOKE `anon`/`authenticated`** dan indeks seluruh FK, `docker-compose.yml` PostgreSQL 17 lokal, skrip `pg_dump` (`backup-postgres.ps1`), skrip verifikasi `verify-supabase-rls.ts`, serta 5 contract test otomatis (`postgres-schema.test.ts`).
- **Daftar Pekerjaan:**
  - [x] Buat `schema.postgresql.prisma` (`TIMESTAMPTZ`, `BIGINT`, `DECIMAL(10,2)`, `directUrl`, seluruh indeks FK) + sinkronisasi indeks FK ke `schema.prisma`.
  - [x] Buat migrasi SQL inisialisasi PostgreSQL 17 & migrasi `ENABLE ROW LEVEL SECURITY` + `REVOKE ALL FROM anon, authenticated`.
  - [x] Tambahkan `docker-compose.yml`, `apps/api/scripts/backup-postgres.ps1`, `apps/api/scripts/verify-supabase-rls.ts`, dan contract test `apps/api/test/postgres-schema.test.ts`.
  - [x] Terapkan migrasi (`db:pg:deploy`), seed harga publik (`db:seed`), dan verifikasi RLS deny-all (`db:pg:verify-rls`) via Prisma CLI pada proyek Supabase `sawitkalkulator` (`oadfundrqshszlrayqvf`).
- **DoD:** `prisma validate`, 21/21 test, `typecheck`, `build`, `prisma migrate status`, dan `db:pg:verify-rls` hijau 100%; siap PR & merge ke `main`.

#### Branch 7: `feat/multi-role-foreman-workspace` *(Selesai & Merged ke `main`)*
- **Base Branch:** `main`
- **Deskripsi:** Menambahkan kolaborasi multi-peran dalam 1 workspace kebun: **Pemilik (`owner`)** akses penuh laporan laba/rugi dan **Mandor (`foreman`)** yang hanya bisa mencatat panen & pengeluaran lapangan tanpa melihat total profit atau menghapus akun/kebun.
- **Daftar Pekerjaan:**
  - [x] Tambah endpoint undang anggota workspace + NestJS `RolesGuard`.
  - [x] Tulis E2E test RBAC memastikan Mandor mendapat `403` saat mengakses laporan profit / hapus workspace.
- **DoD:** Seluruh test RBAC & isolasi role lulus 100%.

#### Branch 8: `feat/field-hardware-bluetooth-receipt` *(Selesai & Merged ke `main`)*
- **Base Branch:** `main`
- **Deskripsi:** Menambahkan dukungan perangkat keras lapangan pada `.apk` Android: cetak struk nota panen via **Printer Bluetooth Thermal 58mm (ESC/POS)** dan lampiran **Foto Nota Timbang RAM** terkompresi (`<=300 KB` JPEG/WebP) dengan validasi MIME + magic-byte di server.
- **Daftar Pekerjaan:**
  - [x] Implementasi formatter ESC/POS 58mm di `@sawit/shared` + jembatan plugin Bluetooth Capacitor.
  - [x] Implementasi kompresi foto client-side & upload aman dengan randomized key di `@sawit/api`.
- **DoD:** Preview struk 58mm rapi dan uji keamanan upload file lulus.

#### Branch 9: `feat/billing-freemium-tiers` *(Selesai & Merged ke `main`)*
- **Base Branch:** `main`
- **Deskripsi:** Mengaktifkan pembatasan paket SaaS (`free` vs `pro` vs `ram_business`) dan integrasi pembayaran lokal Indonesia (QRIS / Midtrans / Xendit) dengan webhook signature verification (`crypto.timingSafeEqual`) serta idempotent payment ledger.
- **Daftar Pekerjaan:**
  - [x] Implementasi guard kuota paket (`planTier`) & webhook handler terverifikasi HMAC.
  - [x] Tulis test webhook replay & signature tampering rejection.
- **DoD:** Aktivasi paket otomatis aman dari spoofing & replay attack.

#### Branch 10: `chore/production-hardening-uupdp` *(Selesai & Merged ke `main`)*
- **Base Branch:** `main`
- **Deskripsi:** Hardening keamanan & kepatuhan pra-rilis publik (OWASP Top 10:2025, ASVS 5.0, UU PDP No. 27/2022): halaman publik `/privacy-policy` & `/terms`, konfigurasi HSTS/CSP produksi, monitoring error, rotasi refresh token, serta uji beban dasar.
- **Daftar Pekerjaan:**
  - [x] Tambah halaman Kebijakan Privasi & Ketentuan Layanan berbahasa Indonesia.
  - [x] Audit `npm audit --omit=dev` dan keamanan header produksi.
- **DoD:** Zero temuan Critical/High pada audit keamanan akhir.

#### Branch 11: `release/v1.0.0` *(Selesai — Tag `v1.0.0`)*
- **Base Branch:** `main`
- **Deskripsi:** Finalisasi rilis publik v1.0.0: pembaruan `CHANGELOG.md`, penetapan `versionName = 1.0.0` & `versionCode = 1` pada Android Gradle (`apps/web/android/app/build.gradle`), smoke test penuh Web + PWA + signed `.apk`, dan pembuatan Git tag `v1.0.0`.
- **DoD:** Web SaaS, PWA, dan file `.apk` v1.0.0 teruji dan siap didistribusikan ke petani sawit.

---

## 3. Peta Dependensi Branch

```mermaid
flowchart LR
    B1["docs/core-project-docs (Done)"] --> B2["feat/shared-domain-engine (Done)"]
    B2 --> B3["feat/nestjs-prisma-api-and-sync (Done)"]
    B3 --> B4["feat/react-localfirst-dexie-capacitor (Done)"]
    B4 --> B5["ci/github-actions-test-and-apk (Done)"]
    B5 --> B6["feat/db-postgresql-migrations (Done)"]
    B5 --> B7["feat/multi-role-foreman-workspace"]
    B5 --> B8["feat/field-hardware-bluetooth-receipt"]
    B6 --> B9["feat/billing-freemium-tiers"]
    B6 --> B10["chore/production-hardening-uupdp"]
    B7 --> B11["release/v1.0.0"]
    B10 --> B11
```
