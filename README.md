# SAKU (Sawit, Analisis, Kas, Untung)

**Public Multi-Tenant SaaS + 100% Offline-First Mobile App (Android `.apk` & PWA)** untuk petani kelapa sawit Indonesia — menghitung hasil panen TBS dengan harga per kilogram yang selalu berubah, mengelola pemasukan & pengeluaran kebun, serta menganalisis laba rugi dan HPP per kg.

---

## Arsitektur Resmi (ADR-002 — Full-Stack TypeScript Monorepo)

Seluruh kode menggunakan **1 bahasa tunggal (TypeScript)** melalui `npm workspaces` sehingga rumus kalkulator TBS (`decimal.js`), skema validasi (`zod`), 13 kategori kebun sawit, dan tipe DTO Delta Sync dibagikan langsung antara backend dan frontend tanpa duplikasi:

| Paket / App | Teknologi | Peran |
| :--- | :--- | :--- |
| **`packages/shared`** (`@sawit/shared`) | TypeScript + **Decimal.js** + **Zod** | Single source of truth: kalkulator TBS exact `HALF_UP`, HPP/kg, nota WhatsApp, skema validasi, & tipe DTO |
| **`apps/api`** (`@sawit/api`) | **NestJS 11** + **Prisma 6** + JWT (`HS256`) + `scrypt` + Helmet + Throttler | Multi-tenant REST API (`/api/v1/*`), Delta Sync (`push`/`pull`), otoritas kalkulasi server, ekspor CSV aman, & UU PDP |
| **`apps/web`** (`@sawit/web`) | **React 19** + Vite 7 + Tailwind CSS v4 + **Dexie.js (IndexedDB)** + **Capacitor 7** | Standalone SPA offline-first (Web Publik, PWA, dan Android `.apk` / `.aab` di `apps/web/android`) |

---

## Dokumentasi Lengkap (`docs/`)

| Dokumen | Deskripsi |
| :--- | :--- |
| [docs/PRD.md](docs/PRD.md) | Product Requirements Document: visi SaaS, persona petani, rumus TBS & HPP, fitur offline `.apk`, UU PDP, monetisasi |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | ADR-002 (NestJS TypeScript Monorepo), arsitektur sistem, mekanisme Delta Sync offline-to-cloud, keamanan OWASP 2025, pipeline `.apk` |
| [docs/DATABASE.md](docs/DATABASE.md) | ERD Multi-Tenant Cloud (Prisma PostgreSQL/SQLite), aturan presisi `BigInt`/`Decimal`, dan skema lokal Dexie.js (IndexedDB) |
| [docs/TASKS.md](docs/TASKS.md) | Breakdown pekerjaan lengkap dalam format Git branch standar developer beserta status, deskripsi, & Definition of Done |
| [docs/AGENTS.md](docs/AGENTS.md) | Kontrak & pedoman wajib bagi developer / AI coding agent pada repositori ini |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Panduan deployment produksi dari 0 hingga selesai (Vercel + Neon PostgreSQL + Android `.apk`) |

---

## Menjalankan di Lokal (Node.js 22+)

```powershell
# 1. Install seluruh workspace dependencies
npm install

# 2. Siapkan environment API (buat apps/api/.env dari .env.example & isi JWT_SECRET >= 32 karakter)
Copy-Item apps\api\.env.example apps\api\.env

# 3. Generate Prisma Client, migrasi & seed referensi harga TBS publik
npm run db:generate
npm run db:migrate
npm run db:seed

# 4. Jalankan NestJS API (port 3001) + React Vite SPA (port 5173) bersamaan
npm run dev
```

### Verifikasi Test, Typecheck, Build, Neon PostgreSQL & Android `.apk` Sync
```powershell
npm run test            # Vitest unit (@sawit/shared) + Postgres/RLS contract & NestJS E2E (@sawit/api)
npm run typecheck       # Strict tsc --noEmit pada seluruh 3 workspace
npm run build           # Compile @sawit/shared, @sawit/api, dan Vite production bundle @sawit/web
npm run db:pg:validate  # Validasi skema produksi PostgreSQL (prisma/schema.postgresql.prisma)
npm run db:pg:deploy    # Jalankan migrasi produksi + RLS default deny-all ke Neon PostgreSQL
npm run cap:sync        # Sinkronkan bundle produksi ke proyek Android Capacitor (apps/web/android)
```
