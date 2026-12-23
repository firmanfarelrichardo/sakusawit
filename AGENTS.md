---
description: ADR-002 NestJS TypeScript Monorepo invariants, Prisma/Decimal.js rules, multi-tenant security, and verification commands for SAKU (Sawit, Analisis, Kas, Untung).
---

# SAKU (Sawit, Analisis, Kas, Untung) Workspace Rules (ADR-002)

## 1. Official Architecture & Source of Truth
- **Stack:** Full-Stack TypeScript Monorepo (`npm workspaces`): `@sawit/shared` (Decimal.js + Zod) + `@sawit/api` (NestJS 11 + Prisma 6 + JWT HS256 + scrypt) + `@sawit/web` (React 19 + Vite 7 + Dexie.js IndexedDB + Capacitor 7 Android `.apk` & PWA).
- **Read First:** Always consult `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/TASKS.md`, and `docs/AGENTS.md`.

## 2. Verification Commands (Mandatory Before Claiming Done)
- Build `@sawit/shared` whenever changing shared code: `npm run build -w @sawit/shared`.
- Run full verification: `npm run test`, `npm run typecheck`, `npm run build`.
- Keep `@vitejs/plugin-react@^5.0.0` (Vite 7) and Prisma `6.x`.

## 3. Domain, Sync & Security Invariants
- **Single Source of Truth:** All TBS & HPP math (`decimal.js` `ROUND_HALF_UP`) and Zod schemas live exclusively in `packages/shared`. Never use raw JS float math for Rupiah; store IDR as `BigInt` and weights as `Decimal`.
- **Server Authority & Immutable Snapshot:** Recalculate harvest totals server-side via `@sawit/shared`, persist immutable `pricePerKgSnapshot`, wrap harvest + linked ledger writes in `prisma.$transaction`, and enforce unique `(workspaceId, clientUuid)` + `(workspaceId, idempotencyKey)` + `SoftDeletes` (`deletedAt`).
- **Zero Hardcoded Secrets & Anti-IDOR:** Validate `JWT_SECRET` (`>=32 chars`, fail-closed), pin JWT to `HS256`, verify passwords with `scrypt` + `timingSafeEqual`, and scope every query/export/sync strictly to `workspaceId`.
- **Database Produksi (Neon PostgreSQL):** Database produksi SAKU menggunakan **Neon PostgreSQL 17** (`ap-southeast-1` Singapore, Free Tier Auto-Wake) yang dikelola eksklusif lewat **Prisma CLI** (`db:pg:deploy`, `db:seed`, `db:pg:verify-rls`) dengan `DATABASE_URL` (Neon `-pooler?sslmode=require&pgbouncer=true`) dan `DIRECT_URL` (Neon direct `?sslmode=require`) di `apps/api/.env` serta Vercel Environment Variables. Jangan menggunakan `supabase_mcp` untuk proyek ini.

## 4. Aturan Git Commit & Pull Request (Wajib Bahasa Indonesia)
- **Bahasa Wajib:** Seluruh teks pesan **Git commit** (subjek dan body) serta **Pull Request** (judul, deskripsi, ringkasan perubahan, dan hasil verifikasi) **WAJIB ditulis dalam Bahasa Indonesia**.
- **Format Conventional Commits:** Tetap gunakan prefix tipe standar (`feat`, `fix`, `docs`, `refactor`, `test`, `ci`, `chore`, `perf`, `build`), diikuti deskripsi berbahasa Indonesia. Contoh: `feat(sync): tambahkan sinkronisasi delta untuk data panen offline`, `fix(kalkulator): perbaiki pembulatan sortasi desimal`.
- **Istilah Teknis:** Nama file, endpoint (`/api/v1/...`), perintah shell, dan istilah kode/library baku (`Prisma`, `Dexie`, `JWT`, `BigInt`) tetap ditulis apa adanya.

## 5. Aturan Branch `production` (Bebas Dokumentasi, `.md`, & File Sampah)
- Branch `production` **dilarang** berisi folder `docs/`, file `*.md` (`README.md`, `AGENTS.md`, `DESIGN.md`, `CHANGELOG.md`, `progres.md`, `.github/pull_request_template.md`), serta file sampah (`*.log`, `*.bak`, `*.tmp`, `*.dump`, `*.db`, `*.sqlite`, `.DS_Store`, `Thumbs.db`).
- **PR/Merge ke `production`:** Workflow `.github/workflows/production-guard.yml` otomatis menolak PR ke `production` yang membawa file terlarang di atas.
- **Cara Rilis ke `production`:** Jangan merge `main` langsung lewat `git merge` biasa jika `main` masih menyimpan `docs/` atau `*.md`. Gunakan GitHub Actions **Release ke Production (Tanpa Docs & Sampah)** (`.github/workflows/release-production.yml`) agar kode dari `main` disinkronkan ke `production` dalam keadaan bersih.
