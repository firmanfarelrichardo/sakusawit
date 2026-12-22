# Desain Database — SAKU (Sawit, Analisis, Kas, Untung) (Prisma Cloud DB + Dexie IndexedDB Local DB)

> **Stack Resmi (ADR-002 — Locked):** Cloud Database dikelola melalui **Prisma 6 ORM** di **NestJS 11** (SQLite untuk dev/test lokal tanpa konfigurasi, **PostgreSQL 17** direkomendasikan untuk produksi PaaS) dan Local Offline Database menggunakan **Dexie.js 4 (IndexedDB)** di Web/PWA & Android `.apk` Capacitor.

---

## 1. Diagram Relasi Entitas (ERD Cloud Multi-Tenant)

```mermaid
erDiagram
    USERS ||--o{ WORKSPACE_MEMBERS : "tergabung"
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
        int id PK
        string name
        string email UK
        string phone UK
        string password_hash
        datetime created_at
        datetime updated_at
    }

    WORKSPACES {
        int id PK
        string client_uuid UK
        string name
        string plan_tier
        string default_region
        int owner_user_id FK
        datetime created_at
        datetime updated_at
    }

    WORKSPACE_MEMBERS {
        int id PK
        int workspace_id FK
        int user_id FK
        string role
        datetime created_at
        datetime updated_at
    }

    ESTATES {
        int id PK
        int workspace_id FK
        string client_uuid
        string name
        decimal area_hectares
        int tree_count
        int planting_year
        string location_label
        boolean is_active
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    TBS_PRICE_REFERENCES {
        int id PK
        int workspace_id FK
        string client_uuid UK
        string province
        string regency
        string buyer_name
        int tree_age_years
        bigint price_per_kg
        string effective_date
        string notes
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    HARVEST_RECORDS {
        int id PK
        int workspace_id FK
        int estate_id FK
        int recorded_by_user_id FK
        string client_uuid
        string idempotency_key
        string harvest_date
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
        string notes
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    TRANSACTION_CATEGORIES {
        int id PK
        int workspace_id FK
        string client_uuid
        string type
        string group_name
        string name
        string slug
        boolean is_system_default
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    TRANSACTIONS {
        int id PK
        int workspace_id FK
        int estate_id FK
        int harvest_record_id FK
        int category_id FK
        int recorded_by_user_id FK
        string client_uuid
        string idempotency_key
        string type
        bigint amount_idr
        string transaction_date
        string description
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    AUDIT_LOGS {
        int id PK
        int workspace_id FK
        int actor_user_id FK
        string action
        string resource_type
        int resource_id
        string metadata_json
        string ip_address
        datetime created_at
    }
```

---

## 2. Aturan Tipe Data & Integritas Wajib (Prisma Schema)

| Kategori Data | Tipe Prisma | Aturan Domain |
| :--- | :--- | :--- |
| **Seluruh Nilai Uang Rupiah** (`*Idr`, `pricePerKg*`, `*Rate`) | `BigInt` (`BIGINT` SQL) | **Dilarang memakai `Float`.** Dihitung dengan `decimal.js` (`ROUND_HALF_UP`) di `@sawit/shared` lalu dikonversi aman ke JSON integer pada serializer boundary. |
| **Berat, Luas & Persentase** (`*Kg`, `areaHectares`, `sortationPercent`) | `Decimal` (`DECIMAL`) | Presisi 2 angka desimal untuk timbangan desimal (misal `1250.55 kg`) dan luas lahan (`2.25 Ha`). |
| **Identitas Sync Offline** (`clientUuid`) | `String` (UUID v4) | Dibangkitkan di client; memiliki `@@unique([workspaceId, clientUuid])` untuk mencegah bentrok antar perangkat offline. |
| **Anti Duplikasi Sinyal Lemah** (`idempotencyKey`) | `String` | `@@unique([workspaceId, idempotencyKey])` pada `harvest_records` & `transactions`. |
| **Penghapusan Sinkronisasi** (`deletedAt`) | `DateTime?` | Soft delete wajib pada tabel sinkronisasi agar delta pull (`/api/v1/sync/pull?since=...`) mengirim tombstone ke perangkat lain. |
| **Snapshot Harga Panen** (`pricePerKgSnapshot`) | `BigInt` | Disimpan permanen saat panen dicatat; perubahan pada `tbs_price_references` **tidak pernah** mengubah histori panen. |

---

## 3. Indeks Database Penting

- **`estates`:** `@@unique([workspaceId, clientUuid])`, `@@index([workspaceId, isActive])`, `@@index([workspaceId, updatedAt])`
- **`harvest_records`:** `@@unique([workspaceId, clientUuid])`, `@@unique([workspaceId, idempotencyKey])`, `@@index([workspaceId, harvestDate])`, `@@index([workspaceId, updatedAt])`
- **`transactions`:** `@@unique([workspaceId, clientUuid])`, `@@unique([workspaceId, idempotencyKey])`, `@@index([workspaceId, transactionDate, type])`, `@@index([workspaceId, updatedAt])`
- **`transaction_categories`:** `@@unique([workspaceId, type, slug])`, `@@unique([workspaceId, clientUuid])`, `@@index([workspaceId, updatedAt])`
- **`tbs_price_references`:** `@@index([workspaceId, effectiveDate])`, `@@index([workspaceId, updatedAt])` (`workspaceId = null` untuk referensi harga publik)
- **`audit_logs`:** `@@index([workspaceId, createdAt])` *(append-only)*

---

## 4. Kategori Bawaan Kebun Sawit (`DEFAULT_PALM_CATEGORIES` di `@sawit/shared`)

13 kategori standar yang otomatis di-provision pada setiap workspace baru maupun database lokal perangkat:
- **Pemasukan (`income`):** `penjualan-tbs`, `penjualan-brondolan`, `pemasukan-lainnya`.
- **Biaya Panen (`expense`):** `upah-panen`, `ongkos-langsir`, `muat-angkut`, `potongan-lain-panen`.
- **Perawatan Kebun (`expense`):** `pupuk`, `herbisida-semprot`, `babat-pruning`.
- **Operasional & Aset (`expense`):** `alat-perbaikan`, `bbm-operasional`, `operasional-lainnya`.

---

## 5. Skema Database Lokal Perangkat (`apps/web/src/db/localDb.ts` — Dexie.js 4)

| Table IndexedDB | Primary Key | Indeks Lokal | Status Sync |
| :--- | :--- | :--- | :--- |
| `estates` | `clientUuid` | `syncStatus, updatedAt, deletedAt` | `'pending' \| 'synced'` |
| `categories` | `clientUuid` | `type, slug, syncStatus, deletedAt` | `'pending' \| 'synced'` |
| `harvests` | `clientUuid` | `idempotencyKey, harvestDate, estateUuid, syncStatus, updatedAt, deletedAt` | `'pending' \| 'synced'` |
| `transactions` | `clientUuid` | `transactionDate, type, estateUuid, harvestUuid, categorySlug, syncStatus, deletedAt` | `'pending' \| 'synced'` |
| `priceReferences` | `clientUuid` | `effectiveDate, isPublic, syncStatus, deletedAt` | `'pending' \| 'synced'` |
| `syncMeta` | `key` | *(key-value)* | `last_synced_at`, `last_used_price_idr` |

---

## 6. Deployment Produksi ke Supabase PostgreSQL (Pola A — Proyek `sawitkalkulator`)

### Informasi Maintenance Akun Supabase
- **Akun Supabase Proyek Ini:** `firmanfarelrichardo@gmail.com` (akun terpisah khusus proyek SawitKalkulator)
- **Nama Proyek:** `sawitkalkulator`
- **Project ID / Ref:** `oadfundrqshszlrayqvf`
- **Project URL:** `https://oadfundrqshszlrayqvf.supabase.co`
- **Region & Pooler Host Aktif:** `eu-west-3` (`aws-0-eu-west-3.pooler.supabase.com`, IPv4 shared pooler — Transaction port `6543`, Session port `5432`). *(Catatan: untuk produksi skala besar di Indonesia, migrasi ke region `ap-southeast-1` Singapore tetap mudah dilakukan kapan saja via `pg_dump`/`pg_restore`.)*
- **Metode Pengelolaan (PENTING — Isolasi MCP):** Plugin `supabase_mcp` di Antigravity sengaja dibiarkan terhubung ke akun Supabase lain. Oleh karena itu, **jangan jalankan tool `supabase_mcp` untuk SawitKalkulator** — seluruh migrasi, seeding, dan verifikasi RLS proyek `oadfundrqshszlrayqvf` dilakukan lewat **Prisma CLI + `apps/api/.env`** (`DATABASE_URL` pooler `6543` & `DIRECT_URL` `5432`). *Jangan pernah commit password DB, publishable key, service role key, atau connection string ke Git.*

Skema produksi tersedia terpisah di `apps/api/prisma/schema.postgresql.prisma` disertai 2 migrasi SQL resmi di `apps/api/prisma/migrations/` agar pengembangan & tes lokal tetap cepat tanpa ketergantungan eksternal (SQLite), sementara produksi langsung terhubung ke **Supabase PostgreSQL 17**:

1. **Connection Pooling (`DATABASE_URL` vs `DIRECT_URL`):**
   - `DATABASE_URL`: Supabase Transaction Pooler (port `6543`, akhiran `?pgbouncer=true`) untuk runtime NestJS.
   - `DIRECT_URL`: Supabase Session/Direct URL (port `5432`) khusus `prisma migrate deploy` dan `pg_dump` (`apps/api/scripts/backup-postgres.ps1`).
2. **Keamanan RLS Default Deny-All (`20261221000002_enable_supabase_rls_deny_all`):**
   - Mengaktifkan `ENABLE ROW LEVEL SECURITY` pada seluruh 9 tabel aplikasi (`users`, `workspaces`, `workspace_members`, `estates`, `tbs_price_references`, `harvest_records`, `transaction_categories`, `transactions`, `audit_logs`) serta `_prisma_migrations`.
   - Mencabut seluruh hak akses (`REVOKE ALL`) dari role client Supabase (`anon`, `authenticated`) pada tabel, sequence, function, dan default privileges agar seluruh akses data wajib melewati autentikasi JWT & scoping `workspaceId` di backend NestJS.
3. **Indeks Foreign Key & Tipe Presisi Postgres:**
   - Seluruh kolom foreign key diindeks (`workspaces_owner_user_id_idx`, `workspace_members_user_id_idx`, `harvest_records_estate_id_idx`, `transactions_category_id_idx`, `transactions_harvest_record_id_idx`, dll.), seluruh timestamp memakai `TIMESTAMPTZ(6)`, mata uang memakai `BIGINT`, dan berat/luas memakai `DECIMAL(10,2)`.
4. **Perintah Deployment & Verifikasi Live Supabase (`oadfundrqshszlrayqvf`):**
   ```powershell
   # Setelah mengisi DATABASE_URL (6543?pgbouncer=true) & DIRECT_URL (5432) di apps/api/.env:
   npm run db:pg:validate
   npm run db:pg:generate
   npm run db:pg:deploy
   npm run db:seed
   npm run db:pg:verify-rls

   # Catatan: sebelum menjalankan test SQLite lokal (`npm run test`), regenerate client SQLite:
   npm run db:generate

   # Opsi uji lokal dengan container PostgreSQL 17
   docker compose up -d postgres
   ```
