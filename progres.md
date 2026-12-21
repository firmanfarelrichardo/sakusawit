# Progres Pengembangan — SawitKalkulator

- **Terakhir Diperbarui:** 2026-12-21
- **Arsitektur Resmi (ADR-002 — Locked):** Full-Stack TypeScript Monorepo (`npm workspaces`): **NestJS 11 + Prisma 6 + `@sawit/shared` (`decimal.js` + `zod`) + React 19 Local-First SPA (`Dexie.js` IndexedDB) + Capacitor 7 Android (`.apk` & PWA)**
- **Branch Aktif:** `feat/db-postgresql-migrations` (dibangun di atas `main`)
- **Status Fase:** **Fase 1 — SELESAI (100%)** | **Fase 2 — Branch 6 (`feat/db-postgresql-migrations`) Siap & Terverifikasi (menunggu keputusan slot proyek Supabase Cloud)**

---

## 1. Ringkasan Pekerjaan Saat Ini (Selesai & Terverifikasi)

Seluruh fondasi aplikasi publik, backend multi-tenant, database offline lokal, sinkronisasi dua arah, proyek Android `.apk`, serta dokumentasi proyek sudah selesai dibangun dan diverifikasi tanpa error:

### A. Dokumentasi & Kontrak Proyek (`Branch 1: docs/core-project-docs`) — SELESAI
- [x] `README.md` & `AGENTS.md` (aturan workspace root yang disetujui melalui `/learn`).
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

### E. Otomasi CI & Build Android `.apk` (`Branch 5: ci/github-actions-test-and-apk`) — SELESAI
- [x] `.github/workflows/ci.yml` — otomatis menjalankan `npm run test`, `npm run typecheck`, dan `npm run build`.
- [x] `.github/workflows/android-apk.yml` — otomatis membangun artifact `.apk` Android di GitHub Actions tanpa perlu Android Studio lokal.

### Status Verifikasi Terakhir
| Pemeriksaan | Hasil |
| :--- | :--- |
| `npm run test` (`@sawit/shared` + `@sawit/api` + Postgres/RLS contract) | **21/21 passed (0 failures)** |
| `npm run typecheck` | **Exit 0 (0 errors)** |
| `npm run build` | **Exit 0** |
| `npm run cap:sync` | **Exit 0 (Android assets & 3 plugins synced)** |
| Audit Browser Live Playwright (`375px`, `768px`, `1440px`) | **0 console errors, zero horizontal overflow** |

---

## 2. Apa yang Dilakukan Selanjutnya (TO-DO — Prioritas Terurut)

### Langkah Operasional Segera (Opsional Sebelum Branch Berikutnya)
- [ ] **Push ke remote GitHub (`git push origin main`)** agar workflow CI (`.github/workflows/ci.yml`) berjalan otomatis dan Anda bisa memicu build `.apk` perdana melalui tab **Actions -> Build Android APK (Capacitor) -> Run workflow**.
- [ ] **Uji instalasi `.apk` perdana di HP Android fisik** dalam mode pesawat (offline penuh) lalu nyalakan data untuk memverifikasi sinkronisasi cloud nyata.

### TO-DO Fase 2 — Kesiapan Produksi SaaS & Fitur Pertumbuhan

1. **[Prioritas 1 — Siap Aktivasi Cloud] Branch `feat/db-postgresql-migrations` — Migrasi Produksi Supabase PostgreSQL 17 (Pola A)**
   - [x] Siapkan `schema.postgresql.prisma` (`DATABASE_URL` pooler + `DIRECT_URL`, `TIMESTAMPTZ`, `BIGINT`, `DECIMAL(10,2)`, seluruh indeks FK), 2 migrasi SQL termasuk **RLS default deny-all + REVOKE `anon`/`authenticated`**, `docker-compose.yml`, `backup-postgres.ps1`, dan 5 contract test (`postgres-schema.test.ts`).
   - [x] Dokumentasikan informasi proyek Supabase live (`sawitkalkulator`, ref `oadfundrqshszlrayqvf`, pooler `aws-0-eu-west-3.pooler.supabase.com`, akun `firmanfarelrichardo@gmail.com`) serta aturan isolasi `supabase_mcp` (kelola via Prisma CLI + `npm run db:pg:verify-rls`) pada `docs/DATABASE.md`, `AGENTS.md`, dan `apps/api/.env.example`.
   - [ ] Tempel `DATABASE_URL` (port `6543?pgbouncer=true`) & `DIRECT_URL` (port `5432`) dengan password asli di `apps/api/.env` lokal Anda, lalu jalankan `npm run db:pg:generate`, `npm run db:pg:deploy`, `npm run db:seed`, dan `npm run db:pg:verify-rls`.
2. **[Prioritas 2] Branch `chore/production-hardening-uupdp` — Hardening Keamanan & Legal Publik**
   - [ ] Tambahkan halaman publik `/privacy-policy` (Kebijakan Privasi sesuai UU PDP No. 27/2022) dan `/terms` (Ketentuan Layanan) berbahasa Indonesia.
   - [ ] Tambahkan mekanisme refresh token / rotasi sesi jangka panjang, HSTS/CSP produksi, konfigurasi domain HTTPS, dan skrip backup database harian.
   - [ ] Audit dependensi produksi (`npm audit --omit=dev`).
3. **[Prioritas 3] Branch `feat/multi-role-foreman-workspace` — Multi-Peran Pemilik & Mandor**
   - [ ] Tambahkan alur undang anggota ke workspace (`owner`, `manager`, `foreman`) dan NestJS `RolesGuard`.
   - [ ] Batasi akses Mandor agar hanya dapat mencatat panen & pengeluaran lapangan tanpa melihat total profit/saldo pemilik atau menghapus kebun/akun (lulus tes RBAC `403`).
4. **[Prioritas 4] Branch `feat/field-hardware-bluetooth-receipt` — Cetak Struk Thermal 58mm & Foto Nota**
   - [ ] Tambahkan formatter struk ESC/POS 58mm di `@sawit/shared` dan integrasi printer Bluetooth thermal pada `.apk`.
   - [ ] Tambahkan fitur lampiran foto nota timbang RAM terkompresi (`<=300 KB`) dengan validasi MIME + magic-byte di backend.
5. **[Prioritas 5] Branch `feat/billing-freemium-tiers` — Monetisasi Paket SaaS (`free` / `pro` / `ram_business`)**
   - [ ] Aktifkan guard kuota fitur paket dan integrasi pembayaran lokal Indonesia (QRIS / Midtrans / Xendit) dengan verifikasi signature HMAC (`timingSafeEqual`) & webhook idempotency.
6. **[Prioritas 6] Branch `release/v1.0.0` — Peluncuran Publik v1.0.0**
   - [ ] Siapkan Android release keystore (disimpan aman di GitHub Secrets), tetapkan `versionName = 1.0.0` & `versionCode = 1`, tulis `CHANGELOG.md`, lakukan smoke test penuh Web + PWA + signed `.apk`/`.aab`, lalu buat tag rilis `v1.0.0`.

---

## 3. Perintah Cepat Pengembangan Harian

```powershell
npm run dev         # Jalankan API NestJS (3001) + React SPA (5173)
npm run test        # Jalankan seluruh automated test (@sawit/shared + @sawit/api)
npm run typecheck   # Cek strict TypeScript di seluruh workspace
npm run build       # Build produksi seluruh monorepo
npm run cap:sync    # Update aset web ke proyek Android Capacitor
```
