# SawitKalkulator — Approved Architecture & Domain Design Specification

- **Date:** 2026-12-21
- **Status:** Upgraded & Locked (ADR-001 — Opsi 1 Approved)
- **Product Level:** Public Multi-Tenant **SaaS (Software as a Service)** — Web App / PWA + Android **`.apk` Offline-First** (deployed on PaaS/VPS infrastructure; never PaaS as the end-user product).
- **Target MVP Users:** Indonesian smallholder palm oil farmers (*petani sawit swadaya / pemilik kebun*), with multi-tenant workspace schema ready for future Mandor / Koperasi / RAM expansion.
- **Tech Stack (Locked — Opsi 1):** **Laravel 12 API (Sanctum) + React Local-First SPA (IndexedDB / Dexie.js) + Tailwind CSS v4 + Capacitor (`.apk` & PWA)** + MySQL 8 / PostgreSQL 17 *(SQLite for local dev/testing)*.
- **Canonical Expanded Docs:** See `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/TASKS.md`, and `docs/AGENTS.md` for full offline-first Delta Sync (`client_uuid`, `SoftDeletes`) and Android `.apk` packaging specifications. *(Note: Initial MVP scaffold used Inertia.js for rapid backend/UI validation and is being decoupled into Standalone React SPA + Sanctum API in Branches 2–9.)*

## 1. Core Domain Rules (Invariants)

1. **Dynamic Price with Immutable Snapshot:**
   - TBS (Tandan Buah Segar) price per kg changes daily/weekly by region, tree age, and RAM/PKS buyer.
   - Farmers can freely type any price per kg immediately; the calculator remembers the last used price locally and records personal price history.
   - Every saved harvest record MUST store `price_per_kg_snapshot` directly as an immutable integer (`BIGINT`). Updating reference prices MUST NEVER mutate past harvest revenue or cashflow reports.
2. **Exact Monetary & Weight Precision:**
   - All Rupiah values (`*_idr`, `price_per_kg_snapshot`) are stored as `BIGINT` (whole Rupiah) and computed with deterministic `bcmath` / exact half-up integer rounding (`PHP_ROUND_HALF_UP`). No IEEE-754 floating-point currency math.
   - All weight and area values (`*_kg`, `area_hectares`, `sortation_percent`) use `DECIMAL(10,2)`.
3. **Realistic TBS Harvest Formula:**
   - `weight_after_tare = max(0, gross_weight_kg - tare_weight_kg)`
   - `sortation_weight_kg = round(weight_after_tare * (sortation_percent / 100), 2)`
   - `net_weight_kg = max(0, round(weight_after_tare - sortation_weight_kg, 2))`
   - `gross_revenue_idr = round(net_weight_kg * price_per_kg)`
   - Direct harvest costs (optional, flexible per mode):
     - Harvest labor (*upah panen / dodos / egrek*): `per_kg` (`rate * net_weight_kg` or `gross_weight_kg` — default `net_weight_kg` configurable), `per_bunch` (`rate * bunch_count`), or `flat` (`amount`).
     - Transport to TPH (*langsir*): `per_kg` or `flat`.
     - Loading & truck freight (*muat & angkut*): `per_kg` or `flat`.
     - Other deductions (*kasbon RAM / iuran jalan*): `flat`.
   - `harvest_cost_total_idr = harvest_labor_idr + langsir_idr + transport_idr + other_deduction_idr`
   - `net_revenue_idr = gross_revenue_idr - harvest_cost_total_idr` (can be negative if kasbon/costs exceed gross revenue — warn farmer visibly!).
   - Agronomic metrics:
     - `bjr_kg = bunch_count > 0 ? round(gross_weight_kg / bunch_count, 2) : null`
     - `effective_price_per_kg = net_weight_kg > 0 ? round(net_revenue_idr / net_weight_kg) : 0`
     - `hpp_per_kg = total_net_weight_kg > 0 ? round(total_expenses_idr / total_net_weight_kg) : null`
4. **Zero-Friction Guest Calculator -> SaaS Conversion:**
   - `/` renders the full TBS Calculator publicly without requiring login.
   - Works offline in browser (client calculation + `localStorage` draft & last-used price + PWA service worker).
   - Provides 1-click **Copy / Share Nota Panen ke WhatsApp** formatted in clear Indonesian.
   - Clicking **"Simpan ke Buku Kas"** while unauthenticated persists the pending harvest draft locally, sends the farmer through fast Register/Login, and restores the draft ready to save immediately.
5. **Atomic Ledger Integration & Idempotency:**
   - Saving a harvest record recalculates all derived totals on the server (never trusting client totals), checks workspace ownership of `estate_id`, and writes `harvest_records` + `transactions` (1 income for `Penjualan TBS` + up to 4 categorized expense entries for non-zero direct harvest costs) inside a single `DB::transaction`.
   - `idempotency_key` (UUID) is unique per `workspace_id` so poor mobile reception / double taps never create duplicate harvest records or duplicate ledger transactions.
6. **Strict Multi-Tenant Security & UU PDP No. 27/2022 Readiness:**
   - Every domain table carries `workspace_id`. All reads, updates, and deletes are strictly scoped to the authenticated user's active workspace (`403`/`404` on cross-tenant access — zero IDOR/BOLA).
   - Server-side validation rejects negative weights/prices, sortation outside `0..100`, or foreign `estate_id`/`category_id`.
   - Security headers middleware, auth rate limiting, `audit_logs` on sensitive actions, and UU PDP self-service **Export All My Data (JSON)** + **Delete Account Permanently**.
7. **Mobile-First Responsive Field UX:**
   - Fluid across `320px–430px` (budget Android in the plantation), `768px` tablet, `1280px` laptop, and `1440px–1920px` desktop with zero horizontal overflow (`scrollWidth <= innerWidth`).
   - High-contrast outdoor-legible palette (calm warm canvas `#F7F8F5`, deep palm green accent `#1B5E3A`, crisp `1px` hairlines), `>=44px` touch targets, `tabular-nums`, and live Indonesian Rupiah formatting.

## 2. Database Schema Summary

- `users`: `id`, `name`, `email` (unique), `phone` (nullable unique), `password`, timestamps.
- `workspaces`: `id`, `name`, `plan_tier` (`free` default), `default_region`, `owner_user_id` (FK), timestamps.
- `workspace_members`: `id`, `workspace_id` (FK), `user_id` (FK), `role` (`owner`, `manager`, `foreman`), timestamps. Unique `(workspace_id, user_id)`.
- `estates`: `id`, `workspace_id` (FK), `name`, `area_hectares` `DECIMAL(10,2)`, `tree_count` `INT`, `planting_year` `SMALLINT`, `location_label`, `is_active`, timestamps.
- `tbs_price_references`: `id`, `workspace_id` (nullable FK — null = public curated reference, non-null = personal history), `province`, `regency`, `buyer_name`, `tree_age_years`, `price_per_kg` `BIGINT`, `effective_date` `DATE`, `notes`, timestamps.
- `harvest_records`: `id`, `workspace_id` (FK), `estate_id` (FK nullable), `recorded_by_user_id` (FK), `idempotency_key` (unique per workspace), `harvest_date` `DATE`, `gross_weight_kg`, `tare_weight_kg`, `sortation_percent`, `sortation_weight_kg`, `net_weight_kg`, `bunch_count`, `bjr_kg`, `price_per_kg_snapshot` `BIGINT`, `gross_revenue_idr` `BIGINT`, `harvest_labor_idr` `BIGINT`, `langsir_idr` `BIGINT`, `transport_idr` `BIGINT`, `other_deduction_idr` `BIGINT`, `harvest_cost_total_idr` `BIGINT`, `net_revenue_idr` `BIGINT`, `buyer_ram_name`, `notes`, timestamps.
- `transaction_categories`: `id`, `workspace_id` (FK), `type` (`income`|`expense`), `group_name`, `name`, `slug`, `is_system_default`, timestamps. Unique `(workspace_id, type, slug)`.
- `transactions`: `id`, `workspace_id` (FK), `estate_id` (FK nullable), `harvest_record_id` (FK nullable, cascade on delete), `category_id` (FK), `recorded_by_user_id` (FK), `idempotency_key` (nullable, unique per workspace), `type` (`income`|`expense`), `amount_idr` `BIGINT`, `transaction_date` `DATE`, `description`, timestamps.
- `audit_logs`: `id`, `workspace_id` (FK nullable), `actor_user_id` (FK nullable), `action`, `resource_type`, `resource_id`, `metadata` (JSON), `ip_address`, `created_at`.
