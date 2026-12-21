# Desain Database — SawitKalkulator (Multi-Tenant Cloud + Local Offline DB)

> **Stack Resmi (Opsi 1 — Locked):** Cloud DB via **Laravel 12 API + Sanctum** (`personal_access_tokens`) dan Local Device DB via **Dexie.js (IndexedDB)** untuk Web/PWA & Android `.apk` Capacitor.

Dokumen ini mendefinisikan skema database sisi **Cloud (MySQL 8 / PostgreSQL 17 / SQLite)** dan padanannya di sisi **Perangkat Lokal (IndexedDB via Dexie.js)** agar sinkronisasi offline-first berjalan akurat, aman, dan tanpa duplikasi.

---

## 1. Diagram Relasi Entitas (ERD Cloud Multi-Tenant)

```mermaid
erDiagram
    USERS ||--o{ WORKSPACE_MEMBERS : "tergabung"
    USERS ||--o{ PERSONAL_ACCESS_TOKENS : "sanctum_token"
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : "memiliki"
    WORKSPACES ||--o{ ESTATES : "mengelola"
    WORKSPACES ||--o{ HARVEST_RECORDS : "mencatat"
    WORKSPACES ||--o{ TRANSACTIONS : "membukukan"
    WORKSPACES ||--o{ TRANSACTION_CATEGORIES : "kategori"
    WORKSPACES ||--o{ TBS_PRICE_REFERENCES : "riwayat_harga"
    WORKSPACES ||--o{ AUDIT_LOGS : "audit"
    ESTATES ||--o{ HARVEST_RECORDS : "hasil_panen"
    ESTATES ||--o{ TRANSACTIONS : "arus_kas"
    HARVEST_RECORDS ||--o{ TRANSACTIONS : "entri_otomatis"
    TRANSACTION_CATEGORIES ||--o{ TRANSACTIONS : "klasifikasi"

    USERS {
        bigint id PK
        string name
        string email UK
        string phone UK
        string password
        timestamp created_at
        timestamp updated_at
    }

    WORKSPACES {
        bigint id PK
        uuid client_uuid UK
        string name
        string plan_tier
        string default_region
        bigint owner_user_id FK
        timestamp created_at
        timestamp updated_at
    }

    WORKSPACE_MEMBERS {
        bigint id PK
        bigint workspace_id FK
        bigint user_id FK
        string role
        timestamp created_at
        timestamp updated_at
    }

    ESTATES {
        bigint id PK
        bigint workspace_id FK
        uuid client_uuid UK
        string name
        decimal area_hectares
        int tree_count
        smallint planting_year
        string location_label
        boolean is_active
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }

    TBS_PRICE_REFERENCES {
        bigint id PK
        bigint workspace_id FK
        uuid client_uuid UK
        string province
        string regency
        string buyer_name
        tinyint tree_age_years
        bigint price_per_kg
        date effective_date
        string notes
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }

    HARVEST_RECORDS {
        bigint id PK
        bigint workspace_id FK
        bigint estate_id FK
        bigint recorded_by_user_id FK
        uuid client_uuid UK
        string idempotency_key UK
        date harvest_date
        decimal gross_weight_kg
        decimal tare_weight_kg
        decimal sortation_percent
        decimal sortation_weight_kg
        decimal net_weight_kg
        int bunch_count
        decimal bjr_kg
        bigint price_per_kg_snapshot
        bigint gross_revenue_idr
        bigint harvest_labor_idr
        bigint langsir_idr
        bigint transport_idr
        bigint other_deduction_idr
        bigint harvest_cost_total_idr
        bigint net_revenue_idr
        string buyer_ram_name
        text notes
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }

    TRANSACTION_CATEGORIES {
        bigint id PK
        bigint workspace_id FK
        uuid client_uuid UK
        string type
        string group_name
        string name
        string slug
        boolean is_system_default
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }

    TRANSACTIONS {
        bigint id PK
        bigint workspace_id FK
        bigint estate_id FK
        bigint harvest_record_id FK
        bigint category_id FK
        bigint recorded_by_user_id FK
        uuid client_uuid UK
        string idempotency_key UK
        string type
        bigint amount_idr
        date transaction_date
        text description
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }

    AUDIT_LOGS {
        bigint id PK
        bigint workspace_id FK
        bigint actor_user_id FK
        string action
        string resource_type
        bigint resource_id
        json metadata
        string ip_address
        timestamp created_at
    }
```

---

## 2. Aturan Tipe Data & Integritas Wajib

| Kategori Data | Tipe Kolom Cloud | Aturan Domain |
| :--- | :--- | :--- |
| **Seluruh Nilai Uang Rupiah** (`*_idr`, `price_per_kg*`) | `BIGINT` (integer penuh) | **Dilarang keras memakai `FLOAT`/`DOUBLE`.** Seluruh kalkulasi memakai `bcmath` + pembulatan `HALF_UP`. |
| **Berat & Luas Lahan** (`*_kg`, `area_hectares`) | `DECIMAL(10, 2)` | Mendukung timbangan desimal (misal `1250.55 kg`) dan luas lahan (`2.25 Ha`). |
| **Persentase Sortasi** (`sortation_percent`) | `DECIMAL(5, 2)` | Rentang valid `0.00` s.d. `100.00`. |
| **Identitas Sync Offline** (`client_uuid`) | `CHAR(36)` / `UUID` | Dibangkitkan di perangkat client (UUID v4), memiliki unique index per `workspace_id` untuk mendukung offline-first & upsert idempotent. |
| **Penghapusan Sinkronisasi** (`deleted_at`) | `TIMESTAMP NULL` | Wajib `SoftDeletes` pada seluruh tabel sinkronisasi (`estates`, `harvest_records`, `transactions`, `transaction_categories`, `tbs_price_references`) agar delta pull bisa menyebarkan status hapus ke perangkat lain. |
| **Snapshot Harga Panen** (`price_per_kg_snapshot`) | `BIGINT` (di `harvest_records`) | Disimpan permanen saat panen dicatat. Perubahan pada `tbs_price_references` **tidak pernah** mengubah data panen lama. |

---

## 3. Spesifikasi Indeks Penting (Performa Multi-Tenant & Delta Sync)

1. **`estates`:**
   - `UNIQUE (workspace_id, client_uuid)`
   - `INDEX (workspace_id, is_active)`
   - `INDEX (workspace_id, updated_at)` *(untuk Delta Pull Sync)*
2. **`harvest_records`:**
   - `UNIQUE (workspace_id, client_uuid)`
   - `UNIQUE (workspace_id, idempotency_key)`
   - `INDEX (workspace_id, harvest_date)`
   - `INDEX (workspace_id, updated_at)`
3. **`transactions`:**
   - `UNIQUE (workspace_id, client_uuid)`
   - `UNIQUE (workspace_id, idempotency_key)`
   - `INDEX (workspace_id, transaction_date, type)`
   - `INDEX (workspace_id, harvest_record_id)`
   - `INDEX (workspace_id, updated_at)`
4. **`transaction_categories`:**
   - `UNIQUE (workspace_id, type, slug)`
   - `UNIQUE (workspace_id, client_uuid)`
5. **`tbs_price_references`:**
   - `INDEX (workspace_id, effective_date)` *(baris dengan `workspace_id = NULL` adalah referensi harga publik yang dikurasi admin)*
   - `INDEX (workspace_id, updated_at)`
6. **`audit_logs`:**
   - `INDEX (workspace_id, created_at)` *(append-only; tidak pernah di-soft-delete oleh user)*
7. **`personal_access_tokens` (Laravel Sanctum):**
   - Tabel bawaan Sanctum (`tokenable_type`, `tokenable_id`, `name`, `token` hash SHA-256 unique, `abilities`, `last_used_at`, `expires_at`). Token mentah tidak pernah disimpan di database.

---

## 4. Kategori Bawaan Kebun Sawit (System Default Seeder)

Setiap `workspace` baru otomatis menerima 13 kategori standar perkebunan sawit:

- **Pemasukan (`income`):**
  1. `penjualan-tbs` — Penjualan TBS *(terhubung otomatis ke kalkulator)*
  2. `penjualan-brondolan` — Penjualan Brondolan
  3. `pemasukan-lainnya` — Pemasukan Kebun Lainnya
- **Pengeluaran — Biaya Panen (`expense`):**
  4. `upah-panen` — Upah Panen (Dodos/Egrek)
  5. `ongkos-langsir` — Ongkos Langsir
  6. `muat-angkut` — Muat & Angkut Truk
  7. `potongan-lain-panen` — Potongan RAM / Kasbon / Iuran
- **Pengeluaran — Perawatan Kebun (`expense`):**
  8. `pupuk` — Pupuk (NPK/Urea/KCl/Dolomit)
  9. `herbisida-semprot` — Herbisida & Semprot Gulma
  10. `babat-pruning` — Upah Babat, Pruning & Piringan
- **Pengeluaran — Operasional & Aset (`expense`):**
  11. `alat-perbaikan` — Alat Kebun & Perbaikan
  12. `bbm-operasional` — BBM & Transportasi Operasional
  13. `operasional-lainnya` — Cicilan, Pajak PBB & Lainnya

---

## 5. Skema Database Lokal Perangkat (Dexie.js / IndexedDB)

Untuk mendukung Web PWA & Android `.apk` **100% offline**, client menyimpan cerminan tabel utama di IndexedDB dengan metadata sinkronisasi tambahan:

| Store Lokal | Primary Key | Indeks Lokal | Kolom Tambahan Sync |
| :--- | :--- | :--- | :--- |
| `estates` | `client_uuid` | `server_id, sync_status, updated_at, deleted_at` | `sync_status` (`synced`\|`pending`), `server_id` |
| `categories` | `client_uuid` | `type, slug, sync_status, deleted_at` | `sync_status`, `server_id` |
| `harvest_records` | `client_uuid` | `harvest_date, estate_uuid, sync_status, updated_at, deleted_at` | `idempotency_key`, `sync_status`, `server_id` |
| `transactions` | `client_uuid` | `transaction_date, type, estate_uuid, harvest_uuid, sync_status, deleted_at` | `idempotency_key`, `sync_status`, `server_id` |
| `price_references` | `client_uuid` | `effective_date, is_public, sync_status, deleted_at` | `sync_status`, `server_id` |
| `sync_meta` | `key` | *(key-value)* | `last_synced_at`, `active_workspace_id`, `last_used_price_idr` |

---

## 6. Strategi Kompatibilitas Multi-Engine (SQLite, MySQL 8, PostgreSQL 17)

- Seluruh migrasi ditulis memakai Laravel Schema Builder standar tanpa syntax spesifik vendor (menghindari `ENUM` native MySQL — gunakan `string(20/30)` + validasi di `FormRequest`).
- Pengujian otomatis (PHPUnit) berjalan cepat pada SQLite `:memory:`, pengembangan Laragon dapat memakai SQLite atau MySQL 8, dan produksi SaaS direkomendasikan memakai **PostgreSQL 17** atau **MySQL 8 Managed**.
