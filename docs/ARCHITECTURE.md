# Arsitektur Sistem — SAKU (Sawit, Analisis, Kas, Untung) (NestJS TypeScript Monorepo + Offline-First `.apk` & PWA)

> **Status Keputusan Arsitektur (ADR-002 — APPROVED & LOCKED):**
> **Full-Stack TypeScript Monorepo:** **NestJS 11 API + Prisma 6 + `@sawit/shared` (Decimal.js + Zod) + React 19 Local-First SPA (Dexie.js IndexedDB) + Capacitor 7 (`.apk` & PWA)**.
> Menggantikan prototipe awal Laravel/Inertia agar backend, frontend web, dan aplikasi Android `.apk` berbagi **1 bahasa tunggal (TypeScript)** dan **1 paket domain (`@sawit/shared`)** tanpa duplikasi rumus maupun kontrak DTO.

---

## 1. Gambaran Besar Arsitektur (Multi-Tenant SaaS + Multi-Platform Offline-First)

```mermaid
flowchart TB
    subgraph SharedPkg["Single Source of Truth (@sawit/shared)"]
        SharedCalc["calculator.ts (Decimal.js ROUND_HALF_UP)"]
        SharedZod["schemas.ts (Strict Zod Validation)"]
        SharedTypes["types.ts & categories.ts (13 Kategori Sawit)"]
    end

    subgraph Clients["Lapisan Pengguna (@sawit/web — 1 Codebase React + TS)"]
        Web["Web Publik & PWA (Browser HP / Desktop)"]
        APK["Android .apk / .aab (Capacitor 7 — apps/web/android)"]
        LocalDB["Local DB: Dexie.js (IndexedDB) + Local HPP Engine"]
        SyncClient["Delta Sync Engine (Push Pending + Pull Cursor)"]
    end

    subgraph CloudAPI["Backend Multi-Tenant SaaS (@sawit/api — NestJS 11)"]
        Gateway["REST API /api/v1 + Helmet + CORS Allowlist + Throttler"]
        Auth["JWT HS256 Auth + scrypt (timingSafeEqual)"]
        Services["HarvestRecorderService, ReportsController, SyncController, PrivacyController"]
        ORM["Prisma 6 ORM (BigInt IDR, Decimal Weights, SoftDeletes)"]
    end

    subgraph PaaSInfra["Infrastruktur Hosting (Lapisan PaaS Gratis Tanpa Kartu)"]
        NodeHost["Vercel Serverless Functions & Static Edge (Node.js 22)"]
        CloudDB["Neon PostgreSQL 17 (ap-southeast-1 Singapore, Auto-Wake) / SQLite (Dev & Test)"]
    end

    SharedPkg --> Clients
    SharedPkg --> CloudAPI

    Web --> LocalDB
    APK --> LocalDB
    LocalDB <--> SyncClient

    SyncClient <-->|"HTTPS JSON Bearer JWT (Saat Online)"| Gateway
    Gateway --> Auth
    Auth --> Services
    Services --> ORM
    ORM --> CloudDB
    CloudAPI --> NodeHost
```

---

## 2. ADR-002: Ringkasan Tech Stack Final

| Lapisan | Teknologi Resmi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Monorepo Orchestration** | `npm workspaces` + TypeScript 5.8 strict | Zero overhead tool tambahan; 1 perintah `npm install`, `npm run test`, `npm run build` untuk seluruh proyek |
| **Shared Domain Package (`@sawit/shared`)** | `decimal.js` + `zod` | Menjamin rumus panen TBS, HPP/kg, validasi input, dan tipe DTO **100% identik** antara browser/APK offline dan server NestJS |
| **Backend API (`@sawit/api`)** | **NestJS 11** + **Prisma 6** + Passport JWT (`HS256`) + `node:crypto` `scrypt` + Helmet + Throttler | Arsitektur modular terstruktur, keamanan enterprise-grade, type-safe ORM, mudah diskalakan ke multi-role & microservices |
| **Frontend SPA (`@sawit/web`)** | **React 19** + Vite 7 + React Router 7 + Tailwind CSS v4 + Lucide Icons | UI responsif mobile-first cepat, ringan, bebas overflow dari `320px` hingga `1920px+` |
| **Local Offline Database** | **Dexie.js 4 (IndexedDB)** + `dexie-react-hooks` | Seluruh menu (Kalkulator, Buku Kas, Kebun, Laporan HPP) membaca/menulis lokal instan (`<50ms`) tanpa internet |
| **Database Cloud Produksi** | **Supabase PostgreSQL 17** (`eu-west-3`, ref `oadfundrqshszlrayqvf`, akun maintenance `firmanfarelrichardo@gmail.com`) | Pola A: Managed PostgreSQL + Transaction Pooler (`6543`) + Session Pooler (`5432`) + RLS default deny-all |
| **Android Packaging (`.apk`)** | **Capacitor 7** (`@capacitor/android`, `@capacitor/network`, `@capacitor/preferences`, `@capacitor/share`) | Membungkus bundle SPA menjadi `.apk` / `.aab` asli dengan akses Share WA native, deteksi jaringan akurat, & penyimpanan token aman |

---

## 3. Kontrak Endpoint REST & Sync API (`/api/v1`)

| Grup | Endpoint | Auth | Deskripsi |
| :--- | :--- | :---: | :--- |
| **Health** | `GET /health` | Publik | Cek kesehatan layanan API |
| **Publik** | `GET /api/v1/public/price-references` | Publik | Referensi harga TBS publik untuk cache awal client |
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | Guest / JWT | Registrasi (+ auto-provision workspace, kebun & 13 kategori), login Bearer token `HS256` |
| **Delta Sync** | `POST /api/v1/sync/push`, `GET /api/v1/sync/pull?since=...` | JWT | Push batch offline idempotent (server hitung ulang via `@sawit/shared`) & pull delta termasuk `deletedAt` |
| **Kebun** | `GET/POST /api/v1/estates`, `PUT/DELETE /api/v1/estates/:clientUuid` | JWT | Manajemen multi-kebun scoped ketat ke `workspaceId` |
| **Panen** | `GET/POST /api/v1/harvests`, `DELETE /api/v1/harvests/:clientUuid` | JWT | Pencatatan panen atomik + linked ledger + immutable `pricePerKgSnapshot` |
| **Kas** | `GET/POST /api/v1/transactions`, `DELETE /api/v1/transactions/:clientUuid` | JWT | Pencatatan pemasukan & pengeluaran manual |
| **Laporan** | `GET /api/v1/reports/summary`, `GET /api/v1/reports/export.csv` | JWT | Laba/Rugi, HPP/kg, produktivitas Ton/Ha, & CSV aman formula-injection |
| **Harga** | `GET/POST /api/v1/price-references`, `DELETE /api/v1/price-references/:clientUuid` | JWT | Log harga RAM/PKS pribadi per workspace |
| **Privasi UU PDP** | `PUT /api/v1/settings/profile`, `GET /api/v1/settings/export-data`, `DELETE /api/v1/settings/account` | JWT | Update profil, ekspor penuh JSON hak subjek data, & hapus akun permanen |

---

## 4. Mekanisme Local-First & Delta Sync Dua Arah

```mermaid
sequenceDiagram
    actor Petani as Petani di Kebun (APK Offline)
    participant Local as Dexie.js IndexedDB
    participant Sync as syncEngine.ts
    participant API as NestJS /api/v1/sync
    participant DB as Cloud DB (Prisma)

    Note over Petani,Local: Tanpa Sinyal (Offline 100%)
    Petani->>Local: Hitung & Simpan Panen + Pengeluaran Pupuk
    Local-->>Petani: Langsung tampil di Buku Kas & Laporan HPP Lokal

    Note over Sync,DB: Sinyal Kembali / User Daftar Akun
    Sync->>Local: Kumpulkan record syncStatus = pending
    Sync->>API: POST /api/v1/sync/push (Bearer JWT + batch UUID)
    API->>API: Validasi Zod + Hitung ulang via @sawit/shared (decimal.js)
    API->>DB: Upsert idempotent dalam prisma.$transaction
    DB-->>API: Accepted clientUuids + serverTimestamp
    API-->>Sync: 200 OK
    Sync->>Local: Tandai synced & bersihkan preview duplikat

    Sync->>API: GET /api/v1/sync/pull?since=last_synced_at
    API->>DB: Ambil delta workspace (termasuk deletedAt tombstones)
    DB-->>API: Delta estates, categories, harvests, transactions, prices
    API-->>Sync: 200 OK + serverTimestamp baru
    Sync->>Local: Merge bulkPut ke Dexie & perbarui cursor
```

---

## 5. Batas Keamanan & Kepatuhan (OWASP 2025 + UU PDP No. 27/2022)

1. **Fail-Closed Secrets & Modern Crypto:** `JWT_SECRET` wajib terisi `>=32 karakter` saat startup (`requireJwtSecret()` menghentikan proses jika kosong). Algoritma JWT dikunci eksplisit ke `HS256`. Password di-hash menggunakan `node:crypto` `scrypt` (salt CSPRNG 16-byte) dan diverifikasi dengan `crypto.timingSafeEqual`.
2. **Strict Multi-Tenant Isolation (Anti-IDOR):** Seluruh query, upsert, delete, sync, laporan, CSV export, dan UU PDP JSON export selalu memfilter `workspaceId: auth.workspace.id`. Foreign key `estateUuid` dan `categorySlug` diverifikasi kepemilikannya di workspace aktif.
3. **Server-Side Authority:** Semua input HTTP divalidasi dengan skema Zod dari `@sawit/shared` (field tak dikenal otomatis di-strip -> anti mass-assignment), dan seluruh total uang panen dihitung ulang di server menggunakan `calculateTbsHarvest`.
4. **Hardening HTTP:** Helmet (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`), `Referrer-Policy`, `Permissions-Policy`, rate limiting `@nestjs/throttler`, dan CORS origin allowlist eksplisit (web + `capacitor://localhost` + `http://localhost`).

---

## 6. Struktur Monorepo Aktual

```text
c:\laragon\www\sawitkalkulator\
├── package.json                     # Root npm workspaces
├── tsconfig.base.json               # Strict TypeScript base config
├── packages/
│   └── shared/                      # @sawit/shared (decimal.js, Zod, categories, format, types)
├── apps/
│   ├── api/                         # @sawit/api (NestJS 11 + Prisma 6 + Vitest/Supertest E2E)
│   │   ├── prisma/schema.prisma
│   │   ├── prisma/seed.ts
│   │   ├── src/
│   │   └── test/api.e2e.test.ts
│   └── web/                         # @sawit/web (React 19 + Dexie + PWA + Capacitor Android)
│       ├── capacitor.config.ts
│       ├── android/                 # Proyek Android Gradle siap build .apk / .aab
│       ├── public/                  # manifest.webmanifest, sw.js, icons/icon.svg
│       └── src/
├── .github/workflows/               # CI test/build & automated Android .apk build
└── docs/                            # PRD.md, ARCHITECTURE.md, DATABASE.md, TASKS.md, AGENTS.md
```
