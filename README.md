# SawitKalkulator

**Public Multi-Tenant SaaS + Offline-First Mobile App (`.apk` & PWA)** untuk petani kelapa sawit Indonesia — menghitung hasil panen TBS dengan harga per kilogram yang selalu berubah, mengelola pemasukan & pengeluaran kebun, serta menganalisis laba rugi dan HPP per kg.

---

## Arsitektur Resmi (Locked — Opsi 1)

- **Model Layanan:** Public Multi-Tenant **SaaS (Software as a Service)** di atas infrastruktur PaaS/VPS.
- **Backend API:** Laravel 12 REST API (`/api/v1/*`) + **Laravel Sanctum** (Bearer Token Auth) + `bcmath` precision engine + Delta Sync (`client_uuid`, `idempotency_key`, `SoftDeletes`).
- **Frontend Local-First:** React 19 + TypeScript + Tailwind CSS v4 + **Dexie.js (IndexedDB)** untuk operasional **100% offline** di seluruh menu.
- **Multi-Platform Distribution:**
  - **Web SaaS Publik & PWA** (akses langsung via browser & installable).
  - **Android `.apk` / Play Store `.aab`** via **Capacitor** (`@capacitor/android`).
- **Database:** MySQL 8 / PostgreSQL 17 (Produksi SaaS) & SQLite (Pengembangan lokal & PHPUnit `:memory:`).

---

## Dokumentasi Lengkap (`docs/`)

| Dokumen | Deskripsi |
| :--- | :--- |
| [docs/PRD.md](docs/PRD.md) | Product Requirements Document: visi SaaS, persona petani, rumus TBS & HPP, fitur offline `.apk`, UU PDP, monetisasi |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | ADR-001 (Opsi 1), arsitektur sistem, mekanisme Delta Sync offline-to-cloud, keamanan OWASP 2025, pipeline build `.apk` |
| [docs/DATABASE.md](docs/DATABASE.md) | ERD Multi-Tenant Cloud, aturan presisi `BIGINT`/`DECIMAL`, Sanctum tokens, dan skema lokal Dexie.js (IndexedDB) |
| [docs/TASKS.md](docs/TASKS.md) | Breakdown pekerjaan lengkap dalam 14 Git branch standar developer beserta deskripsi & Definition of Done |
| [docs/AGENTS.md](docs/AGENTS.md) | Kontrak & pedoman wajib bagi developer / AI coding agent pada repositori ini |

---

## Menjalankan di Lokal (Windows / Laragon)

### 1. Menjalankan Server Lokal (SQLite — Tanpa Menyalakan MySQL)
```powershell
php -d extension=pdo_sqlite -d extension=sqlite3 artisan migrate --seed
php -d extension=pdo_sqlite -d extension=sqlite3 -S 127.0.0.1:8000 -t public
```

### 2. Menjalankan dengan MySQL Laragon
Ubah `.env` ke `DB_CONNECTION=mysql` (dengan database `sawitkalkulator` di Laragon), lalu jalankan:
```powershell
php artisan migrate --seed
```

### 3. Verifikasi Test & Build
```powershell
# Automated PHPUnit test suite (Windows/Laragon PHP 8.2 SQLite in-memory)
php -d extension=pdo_sqlite -d extension=sqlite3 vendor/bin/phpunit

# TypeScript strict check & Vite production build
npx tsc --noEmit
npm run build
```
