# Arsitektur Sistem — SawitKalkulator (Web SaaS + PWA + Android `.apk` Offline-First)

> **Status Keputusan Arsitektur (ADR-001 — APPROVED & LOCKED):**
> **Opsi 1 (Resmi):** **Laravel 12 API (Sanctum) + React Local-First SPA (IndexedDB / Dexie.js) + Capacitor (`.apk` & PWA)**.
> Seluruh pengembangan lanjutan dari tahap ini ke depan wajib mengikuti arsitektur ini dan tidak lagi menambah halaman baru yang terikat pada Inertia.js.

Dokumen ini menjelaskan keputusan arsitektur berkelanjutan untuk **SawitKalkulator**, kontrak API `/api/v1/*`, mekanisme Delta Sync offline-first, batas keamanan multi-tenant, serta strategi build `.apk`.

---

## 1. Gambaran Besar Arsitektur (SaaS di Atas PaaS + Multi-Platform Client)

```mermaid
flowchart TB
    subgraph Clients["Lapisan Pengguna (1 Codebase React + TypeScript)"]
        Web["Web Publik & PWA (Browser HP / Desktop)"]
        APK["Android .apk / .aab (Capacitor Native Wrapper)"]
        IOS["iOS .ipa (Opsional Masa Depan via Capacitor)"]
    end

    subgraph LocalEngine["Local-First Engine (Di Perangkat User)"]
        UI["React 19 + Tailwind CSS v4 + Router"]
        CalcClient["Shared TBS Calculator Engine (TS)"]
        LocalDB["Local DB: IndexedDB (Dexie.js) / SQLite"]
        SyncQueue["Delta Sync & Outbox Queue (UUID + Idempotency)"]
    end

    subgraph CloudSaaS["Backend Multi-Tenant SaaS (Laravel 12 API)"]
        Gateway["REST API /api/v1 + Rate Limiter + Security Headers"]
        Auth["Laravel Sanctum Token Auth"]
        Domain["Domain Services: TbsCalculator (bcmath), HarvestRecorder, FinancialReport"]
        SyncAPI["Sync Controller (/api/v1/sync Pull & Push)"]
        Privacy["UU PDP Export/Delete & AuditLogger"]
    end

    subgraph PaaSInfra["Infrastruktur Hosting (Lapisan PaaS / VPS)"]
        AppHost["Container / PaaS App Server (PHP 8.2+)"]
        CloudDB["Managed MySQL 8 / PostgreSQL 17"]
        Backup["Automated Daily Backups & Object Storage"]
    end

    Web --> LocalEngine
    APK --> LocalEngine
    IOS --> LocalEngine

    UI --> CalcClient
    UI --> LocalDB
    LocalDB <--> SyncQueue

    SyncQueue <-->|"HTTPS JSON (Saat Online)"| Gateway
    Gateway --> Auth
    Auth --> Domain
    Auth --> SyncAPI
    Auth --> Privacy

    CloudSaaS --> AppHost
    AppHost --> CloudDB
    AppHost --> Backup
```

---

## 2. ADR-001: Keputusan Arsitektur Resmi (Opsi 1 — Locked)

### Ringkasan Tech Stack Final

| Lapisan | Teknologi Resmi | Peran Utama |
| :--- | :--- | :--- |
| **Backend SaaS API** | Laravel 12 (PHP 8.2+) + **Laravel Sanctum** | REST API `/api/v1/*`, Bearer token auth, isolasi multi-tenant, validasi & otoritas kalkulasi `bcmath`, Delta Sync |
| **Database Cloud** | MySQL 8 / PostgreSQL 17 *(SQLite untuk lokal/test)* | Penyimpanan terpusat multi-tenant (`BIGINT` IDR, `DECIMAL(10,2)`, `client_uuid`, `SoftDeletes`) |
| **Frontend App (1 Codebase)** | React 19 + TypeScript + Tailwind CSS v4 + React Router | Standalone SPA mobile-first yang berjalan identik di Web, PWA, dan Android `.apk` |
| **Local Offline Database** | **Dexie.js (IndexedDB)** *(opsi SQLite native via Capacitor di masa depan)* | Penyimpanan lokal penuh di perangkat agar seluruh menu bekerja **100% offline** |
| **Mobile Wrapper (`.apk`)** | **Capacitor** (`@capacitor/core`, `@capacitor/android`, `@capacitor/share`, `@capacitor/network`, `@capacitor/preferences`) | Membungkus bundle React SPA menjadi `.apk` / `.aab` Android asli & membuka akses fitur native |
| **Web Offline Shell** | Web App Manifest + Service Worker (PWA) | Cache aset statis & instalasi cepat dari browser tanpa Play Store |

### Mengapa Opsi 1 Dipilih Dibanding Inertia.js maupun Flutter Terpisah?

Pada fase awal (scaffold MVP di Laragon), Laravel 12 + Inertia.js mempercepat validasi domain dan seluruh service backend. Namun untuk target produk jangka panjang berupa **aplikasi Android `.apk` yang 100% offline di perkebunan sawit**:

1. **Keterbatasan Inertia untuk `.apk` Offline:** Inertia membutuhkan server PHP untuk merespons setiap perpindahan halaman (`XHR` JSON props). File `.apk` tidak menjalankan server PHP di dalam HP, sehingga menu Buku Kas, Kebun, dan Laporan tidak bisa dibuka saat tanpa sinyal jika tetap memakai Inertia.
2. **Keunggulan Opsi 1 (Laravel 12 API + React Local-First SPA + Capacitor):**
   - **~85% aset proyek yang sudah dibangun tetap dipakai ulang:** Seluruh domain service Laravel (`TbsCalculatorService`, `HarvestRecorderService`, `FinancialReportService`, `WorkspaceProvisioningService`, `AuditLogger`), migrasi database, 26+ tes PHPUnit, serta hampir seluruh komponen UI React & Tailwind CSS tetap dipertahankan.
   - **1 Codebase Frontend untuk 3 Target Distribusi** (vs 2 bahasa/tim pada Flutter terpisah):
     - **Web SaaS Publik & PWA:** Static SPA build (`dist/`) yang cepat, ringan, dan installable dari browser.
     - **Android `.apk` / Play Store `.aab`:** Dibungkus langsung oleh **Capacitor** (`@capacitor/android`) menjadi aplikasi Android asli yang memuat bundle lokal dari dalam APK — berjalan **100% offline** di seluruh menu.
     - **Hardware Native Ready:** Memungkinkan integrasi plugin Capacitor untuk Share WhatsApp native, kamera foto nota timbang, dan cetak struk Bluetooth thermal 58mm di masa depan.

### Kontrak Endpoint API Inti (`/api/v1`)

| Grup | Endpoint | Autentikasi | Fungsi |
| :--- | :--- | :---: | :--- |
| **Publik** | `GET /api/v1/public/price-references` | Publik | Ambil daftar referensi harga TBS publik untuk cache lokal |
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | Guest / Sanctum | Registrasi (+ auto-provision workspace), login Bearer token, cabut token |
| **Delta Sync** | `POST /api/v1/sync/push`, `GET /api/v1/sync/pull?since=...` | Sanctum | Push batch offline (idempotent + server-side `bcmath`) & pull delta termasuk soft-delete |
| **Domain REST** | `/api/v1/estates`, `/api/v1/harvests`, `/api/v1/transactions`, `/api/v1/price-references` | Sanctum | CRUD langsung & inspeksi resource scoped ke `workspace_id` |
| **Laporan** | `GET /api/v1/reports/summary`, `GET /api/v1/reports/export.csv` | Sanctum | Laporan Laba/Rugi, HPP/kg, performa kebun, dan ekspor CSV aman |
| **Privasi UU PDP** | `GET /api/v1/settings/export-data`, `DELETE /api/v1/settings/account` | Sanctum | Ekspor penuh JSON hak subjek data & penghapusan akun permanen |

---

## 3. Arsitektur Local-First & Mekanisme Delta Sync

### Prinsip Kerja Data di Perangkat

1. **Read & Write ke Local DB Dulu:** Setiap kali petani menghitung panen, menyimpan transaksi pupuk, atau mengedit kebun, aplikasi menulis langsung ke **Dexie.js (IndexedDB)** di perangkat dengan `client_uuid` (UUID v4) dan status `sync_status = 'pending'`. UI merespons instan (`<50ms`) meski HP dalam mode pesawat.
2. **Mode Tamu Lokal -> Migrasi Mulus ke Cloud:** Petani yang belum punya akun tetap bisa memakai kalkulator dan buku kas lokal di HP. Begitu mereka mendaftar/login via Sanctum API, seluruh record lokal berstatus `pending` otomatis di-push ke workspace cloud mereka.
3. **Delta Sync Dua Arah (Push & Pull):**

```mermaid
sequenceDiagram
    actor Petani as Petani di Kebun (APK Offline)
    participant Local as Local DB (Dexie / IndexedDB)
    participant Sync as Sync Worker (Client)
    participant API as Laravel /api/v1/sync
    participant DB as Cloud DB (MySQL/Postgres)

    Note over Petani,Local: Kondisi Tanpa Sinyal (Offline)
    Petani->>Local: Simpan Panen TBS (client_uuid + idempotency_key)
    Petani->>Local: Catat Pengeluaran Pupuk (client_uuid)
    Local-->>Petani: Langsung tampil di Buku Kas & Laporan HPP Lokal

    Note over Sync,DB: HP Mendapat Sinyal (Online)
    Sync->>Local: Ambil semua record dengan sync_status = pending
    Sync->>API: POST /api/v1/sync/push (Bearer Sanctum Token + batch perubahan)
    API->>API: Verifikasi kepemilikan workspace_id + Hitung ulang TBS di server (bcmath)
    API->>DB: Upsert idempotent dalam DB::transaction (anti duplikasi via client_uuid)
    DB-->>API: Kembalikan daftar accepted UUID + server_timestamp
    API-->>Sync: 200 OK (accepted + conflicts jika ada)
    Sync->>Local: Tandai record synced

    Sync->>API: GET /api/v1/sync/pull?since=last_synced_at
    API->>DB: Ambil perubahan workspace sejak since (termasuk soft-deleted)
    DB-->>API: Delta estates, harvests, transactions, categories, prices
    API-->>Sync: 200 OK + new_cursor
    Sync->>Local: Merge delta ke Local DB & simpan last_synced_at
```

### Aturan Resolusi Konflik (Deterministic & Sederhana)
- **Insert Baru:** Tidak pernah bentrok karena setiap entitas memakai `client_uuid` (UUID v4) yang unik per workspace.
- **Update Bersamaan (2 perangkat):** Menggunakan **Last-Write-Wins (LWW)** berdasarkan `client_updated_at` / `updated_at` UTC, dengan **server selalu memvalidasi ulang angka perhitungan panen** via `TbsCalculatorService`.
- **Penghapusan (Delete):** Menggunakan **Soft Delete (`deleted_at`)** sehingga perangkat lain yang menarik delta sync tahu record tersebut telah dihapus dan ikut menghapusnya di tampilan lokal.

---

## 4. Batas Keamanan & Isolasi Multi-Tenant (OWASP 2025 + UU PDP)

1. **Autentikasi & Token Hygiene:**
   - Web & Mobile `.apk` memakai **Laravel Sanctum** Personal Access Token (disimpan aman di Capacitor Preferences/Secure Storage pada native mobile; masa berlaku & rotasi terkelola; dapat dicabut per perangkat saat logout).
   - Rate limiting ketat pada `/api/v1/auth/login`, `/api/v1/auth/register`, dan `/api/v1/sync/*`.
2. **Isolasi Multi-Tenant (Zero IDOR/BOLA):**
   - Middleware/Context selalu me-resolve `$workspace` aktif milik user terautentikasi.
   - Setiap query, route binding, foreign key (`estate_uuid`/`estate_id`, `category_uuid`/`category_id`), CSV export, dan UU PDP export WAJIB memverifikasi `workspace_id`.
3. **Server-Side Authority:**
   - Client melakukan kalkulasi preview secara lokal agar instan saat offline, namun saat sync/push ke backend, **server selalu menghitung ulang** `net_weight_kg`, `gross_revenue_idr`, `harvest_cost_total_idr`, dan `net_revenue_idr` dari input mentah menggunakan `TbsCalculatorService` (`bcmath`).
4. **Hardening HTTP & CORS:**
   - CORS dikonfigurasi ketat untuk origin web produksi, `capacitor://localhost`, dan `http://localhost` (Android Capacitor WebView) — tidak pernah `origin: *` dengan credentials.
   - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

---

## 5. Struktur Direktori Target (Monorepo Terpadu)

```text
c:\laragon\www\sawitkalkulator\
├── app/
│   ├── Data/                  # DTO kalkulasi & sync payload
│   ├── Http/
│   │   ├── Controllers/Api/V1/# REST API & Sync endpoints (Sanctum)
│   │   ├── Middleware/        # SecurityHeaders, ResolveWorkspace
│   │   └── Requests/          # Validasi input & ownership rules
│   ├── Models/                # Eloquent multi-tenant + SoftDeletes + UUID
│   └── Services/              # TbsCalculatorService, HarvestRecorderService, SyncService, FinancialReportService
├── database/
│   ├── migrations/            # Skema kompatibel MySQL 8, PostgreSQL 17, SQLite
│   └── seeders/               # Referensi harga daerah & kategori sawit
├── frontend/ (atau resources/js/)
│   ├── src/
│   │   ├── db/                # Dexie.js Local DB schema & repository
│   │   ├── sync/              # Delta Sync engine (push/pull/retry)
│   │   ├── lib/               # calculator.ts, format.ts, whatsapp.ts
│   │   ├── pages/             # Calculator, Ledger, Estates, Reports, Settings, Auth
│   │   └── layouts/           # Responsive Mobile-First AppShell
│   └── android/               # Proyek Capacitor Android untuk build .apk / .aab
├── docs/                      # PRD.md, ARCHITECTURE.md, DATABASE.md, TASKS.md, AGENTS.md
└── tests/                     # Unit (bcmath) & Feature (API, Sync, IDOR, UU PDP)
```

---

## 6. Pipeline Build & Distribusi Multi-Platform

1. **Web SaaS + PWA:** `npm run build` menghasilkan aset statis + PWA manifest + Service Worker; deploy ke PaaS/VPS bersama Laravel API.
2. **Android `.apk` (Direct Share WA & Google Play `.aab`):**
   - Lokal (jika Android SDK/JDK tersedia): `npm run build && npx cap sync android && cd android && ./gradlew assembleRelease`.
   - Cloud CI (**GitHub Actions — Direkomendasikan agar tidak membebani laptop lokal**): workflow otomatis membangun signed `.apk` (untuk distribusi langsung petani) dan `.aab` (untuk Play Store) setiap kali tag rilis `v*.*.*` di-push.
