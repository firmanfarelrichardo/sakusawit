# SawitKalkulator MVP Implementation Plan

> **Status:** Tasks 1–9 (Tahap 0 — MVP Baseline di `main`, 26 tests / 147 assertions) **SELESAI**.
> **Architecture Upgrade (ADR-001 — Opsi 1 Locked):** Arsitektur resmi proyek telah ditetapkan ke **Laravel 12 API (Sanctum) + React Local-First SPA (IndexedDB / Dexie.js) + Capacitor (`.apk` & PWA)** untuk dukungan `.apk` 100% offline.
> **Rencana Eksekusi Aktif (Branches 2–14):** Gunakan [`docs/TASKS.md`](../../TASKS.md) bersama [`docs/ARCHITECTURE.md`](../../ARCHITECTURE.md) dan [`docs/DATABASE.md`](../../DATABASE.md) untuk seluruh pengembangan lanjutan.

**Goal (MVP Baseline):** Build a public, mobile-first multi-tenant SaaS web application & PWA for Indonesian palm oil farmers with a dynamic-price TBS harvest calculator, WhatsApp receipt sharing, multi-estate management, income/expense cashflow ledger, HPP/kg profit analytics, and UU PDP privacy controls.

**Architecture (MVP Baseline -> Upgraded to Opsi 1):** Initial scaffold built as a Laravel 12 Modular Monolith to validate all domain services (`TbsCalculatorService`, `HarvestRecorderService`, `FinancialReportService`, `WorkspaceProvisioningService`) and mobile-first React UI; now evolving into **Laravel 12 Sanctum REST/Sync API + React Local-First SPA (Dexie.js) + Capacitor Android `.apk` & PWA** per `docs/ARCHITECTURE.md`.

**Tech Stack (Locked — Opsi 1):** PHP 8.2, Laravel 12 + Laravel Sanctum, React 19 + TypeScript + React Router + Dexie.js (IndexedDB), Tailwind CSS v4, Vite 7, Capacitor Android (`.apk` / `.aab`), Lucide Icons, MySQL 8 / PostgreSQL 17 / SQLite, PHPUnit 11.

**Spec:** `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, and `docs/superpowers/specs/2026-12-21-sawitkalkulator-design.md`

## Global Constraints

- PHP 8.2.30 on Windows/Laragon; run PHPUnit & Artisan with `-d extension=pdo_sqlite -d extension=sqlite3` when using SQLite (`DB_CONNECTION=sqlite`) while keeping all migrations 100% compatible with MySQL 8.
- All IDR monetary columns MUST use `BIGINT` (integer Rupiah); all weight/area/percentage columns MUST use `DECIMAL(10,2)`.
- Every harvest save MUST persist immutable `price_per_kg_snapshot` and recalculate derived totals server-side.
- Every tenant query and route binding MUST enforce `workspace_id` scoping (`403`/`404` on cross-tenant access).
- UI MUST be mobile-first, overflow-free (`scrollWidth <= innerWidth`) across `375px`, `768px`, and `1440px`, with `>=44px` touch targets and `tabular-nums`.

## Review Focus

1. **Cross-tenant IDOR on foreign keys:** User A submits User B's `estate_id` or `category_id` when recording a harvest or transaction -> MUST be rejected (`422` or `403`), never saved.
2. **Client-side total tampering:** Malicious request sends `gross_revenue_idr=999999999` with `gross_weight_kg=100` and `price_per_kg=2500` -> Server MUST ignore client totals and store `250000`.
3. **Price reference mutation vs historical immutability:** Updating or deleting a `tbs_price_references` row MUST leave existing `harvest_records.price_per_kg_snapshot` and `transactions.amount_idr` untouched.
4. **Offline double-submit / poor signal retry:** Re-submitting the same `idempotency_key` for a harvest MUST return the existing record without duplicating `harvest_records` or `transactions`.
5. **Extreme numeric edge cases:** `tare_weight_kg > gross_weight_kg` clamps net weight to `0` (never negative weight); `harvest_cost_total_idr > gross_revenue_idr` (heavy kasbon) cleanly yields negative `net_revenue_idr`; `bunch_count = 0` yields `bjr_kg = null` without division-by-zero; `total_net_weight_kg = 0` yields `hpp_per_kg = null`.

---

### Task 1: Project Setup, Inertia + React + TypeScript + Tailwind + Security Middleware

**Files:**
- Modify: `package.json`, `vite.config.js`, `bootstrap/app.php`, `resources/css/app.css`, `resources/views/app.blade.php`
- Create: `tsconfig.json`, `resources/js/app.tsx`, `app/Http/Middleware/HandleInertiaRequests.php`, `app/Http/Middleware/SecurityHeaders.php`, `public/manifest.webmanifest`, `public/sw.js`

- [ ] **Step 1:** Install frontend dependencies (`react`, `react-dom`, `@inertiajs/react`, `@vitejs/plugin-react`, `lucide-react`, `typescript`, `@types/react`, `@types/react-dom`).
- [ ] **Step 2:** Configure Vite + React + Tailwind v4 + Inertia middleware + security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- [ ] **Step 3:** Create `database/database.sqlite` and verify `php -d extension=pdo_sqlite -d extension=sqlite3 artisan test` runs cleanly.
- [ ] **Step 4:** Commit scaffold.

### Task 2: Multi-Tenant Database Schema, Eloquent Models & Default Category Seeder

**Files:**
- Create: Migrations for `workspaces`, `workspace_members`, `estates`, `tbs_price_references`, `harvest_records`, `transaction_categories`, `transactions`, `audit_logs`, plus `phone` column on `users`.
- Create: Models `Workspace`, `WorkspaceMember`, `Estate`, `TbsPriceReference`, `HarvestRecord`, `TransactionCategory`, `Transaction`, `AuditLog`, and update `User`.
- Create: `app/Services/WorkspaceProvisioningService.php`, `database/seeders/TbsPriceReferenceSeeder.php`
- Test: `tests/Feature/WorkspaceProvisioningTest.php`

**Interfaces:**
- Produces: `WorkspaceProvisioningService::provisionForUser(User $user, ?string $workspaceName = null, ?string $defaultRegion = null): Workspace`

- [ ] **Step 1:** Write failing test `WorkspaceProvisioningTest` verifying new user gets personal workspace (`plan_tier=free`), `owner` membership, 1 default estate, and default Indonesian palm oil income/expense categories.
- [ ] **Step 2:** Run test -> verify FAIL.
- [ ] **Step 3:** Create migrations, models, and `WorkspaceProvisioningService`.
- [ ] **Step 4:** Run test -> verify PASS.
- [ ] **Step 5:** Commit.

### Task 3: TBS Harvest Calculator Engine (TDD)

**Files:**
- Create: `app/Data/TbsCalculationInput.php`, `app/Data/TbsCalculationResult.php`, `app/Services/TbsCalculatorService.php`
- Test: `tests/Unit/TbsCalculatorServiceTest.php`

**Interfaces:**
- Produces: `TbsCalculatorService::calculate(TbsCalculationInput $input): TbsCalculationResult`
- Produces: `TbsCalculatorService::calculateHppPerKg(int $totalExpenseIdr, float $totalNetWeightKg): ?int`

- [ ] **Step 1:** Write failing unit tests covering: standard gross/tare/sortation/price calculation, decimal weights (`1250.55 kg`), cost modes (`per_kg`, `per_bunch`, `flat`), `tare > gross` clamp to `0`, `bunch_count = 0` (`bjr = null`), negative net revenue when kasbon exceeds gross, BJR calculation, effective price/kg, and HPP/kg with zero-harvest guard.
- [ ] **Step 2:** Run `phpunit tests/Unit/TbsCalculatorServiceTest.php` -> verify FAIL.
- [ ] **Step 3:** Implement `TbsCalculatorService` using exact `bcmath` arithmetic + deterministic half-up integer rounding.
- [ ] **Step 4:** Run unit tests -> verify PASS.
- [ ] **Step 5:** Commit.

### Task 4: Authentication, Workspace Context & UU PDP Privacy Endpoints (TDD)

**Files:**
- Create: `app/Http/Controllers/Auth/RegisteredUserController.php`, `app/Http/Controllers/Auth/AuthenticatedSessionController.php`, `app/Http/Controllers/AccountPrivacyController.php`, `app/Services/AuditLogger.php`
- Modify: `routes/web.php`, `app/Http/Middleware/HandleInertiaRequests.php`
- Test: `tests/Feature/AuthAndPrivacyTest.php`

**Interfaces:**
- Consumes: `WorkspaceProvisioningService::provisionForUser`
- Produces: Routes `POST /register`, `POST /login`, `POST /logout`, `GET /settings/export-data`, `DELETE /settings/account`; `AuditLogger::log(...)`

- [ ] **Step 1:** Write failing tests for registration (auto-provisions workspace + audit log), login/logout, rate limiting, JSON data export (UU PDP, only exports caller's workspace data), and permanent account deletion (cascades user + owned personal workspace).
- [ ] **Step 2:** Run test -> verify FAIL.
- [ ] **Step 3:** Implement controllers, routes, and `AuditLogger`.
- [ ] **Step 4:** Run test -> verify PASS.
- [ ] **Step 5:** Commit.

### Task 5: Estates CRUD & Strict Multi-Tenant Isolation (TDD)

**Files:**
- Create: `app/Http/Controllers/EstateController.php`, `app/Http/Requests/StoreEstateRequest.php`, `app/Http/Requests/UpdateEstateRequest.php`
- Test: `tests/Feature/EstateManagementTest.php`

**Interfaces:**
- Produces: Routes `GET /estates`, `POST /estates`, `PUT /estates/{estate}`, `DELETE /estates/{estate}` scoped strictly to active workspace.

- [ ] **Step 1:** Write failing tests covering list, create, update, archive/delete estate, validation of negative hectares, and cross-tenant IDOR (`403`/`404` when User B attempts to update/delete User A's estate).
- [ ] **Step 2:** Run test -> verify FAIL.
- [ ] **Step 3:** Implement `EstateController` and FormRequests.
- [ ] **Step 4:** Run test -> verify PASS.
- [ ] **Step 5:** Commit.

### Task 6: Harvest Recording, Atomic Cashflow Sync, Idempotency & Price Immutability (TDD)

**Files:**
- Create: `app/Services/HarvestRecorderService.php`, `app/Http/Controllers/CalculatorController.php`, `app/Http/Controllers/HarvestController.php`, `app/Http/Requests/StoreHarvestRequest.php`
- Test: `tests/Feature/HarvestRecordingTest.php`

**Interfaces:**
- Consumes: `TbsCalculatorService::calculate`, `AuditLogger::log`
- Produces: `HarvestRecorderService::record(Workspace $workspace, User $user, array $validated): HarvestRecord`; Routes `GET /`, `POST /harvests`, `DELETE /harvests/{harvest}`

- [ ] **Step 1:** Write failing feature tests covering: guest access to `/` without login, authenticated harvest save atomically creating income + itemized expense transactions, server recalculating tampered client totals, idempotency key deduplication, rejecting foreign `estate_id` (cross-tenant IDOR), deleting harvest cascading its linked ledger transactions, and verifying price reference updates do not alter saved `price_per_kg_snapshot`.
- [ ] **Step 2:** Run test -> verify FAIL.
- [ ] **Step 3:** Implement `HarvestRecorderService`, `CalculatorController`, `HarvestController`, and `StoreHarvestRequest`.
- [ ] **Step 4:** Run test -> verify PASS.
- [ ] **Step 5:** Commit.

### Task 7: Cashflow Ledger (Income/Expense), Financial Analytics (HPP/kg) & CSV Export (TDD)

**Files:**
- Create: `app/Services/FinancialReportService.php`, `app/Http/Controllers/TransactionController.php`, `app/Http/Controllers/ReportController.php`, `app/Http/Requests/StoreTransactionRequest.php`, `app/Http/Controllers/PriceReferenceController.php`
- Test: `tests/Feature/CashflowAndReportTest.php`

**Interfaces:**
- Consumes: `TbsCalculatorService::calculateHppPerKg`
- Produces: Routes `GET /transactions`, `POST /transactions`, `DELETE /transactions/{transaction}`, `GET /reports`, `GET /reports/export.csv`, `POST /price-references`

- [ ] **Step 1:** Write failing tests covering: manual income/expense creation, rejecting foreign `category_id`/`estate_id`, filtering by date range/estate/type, accurate Laba Bersih + HPP/kg + Yield Ton/Ha calculation, cross-tenant isolation on deletion and reporting, CSV export containing only caller's workspace data, and personal price history tracking.
- [ ] **Step 2:** Run test -> verify FAIL.
- [ ] **Step 3:** Implement `FinancialReportService`, `TransactionController`, `ReportController`, `PriceReferenceController`.
- [ ] **Step 4:** Run test -> verify PASS.
- [ ] **Step 5:** Commit.

### Task 8: Mobile-First Responsive React UI, Offline Draft Sync & PWA

**Files:**
- Create: `resources/js/types/sawit.ts`, `resources/js/lib/calculator.ts`, `resources/js/lib/format.ts`, `resources/js/lib/storage.ts`, `resources/js/layouts/AppShell.tsx`
- Create Pages: `resources/js/pages/Calculator/Index.tsx`, `resources/js/pages/Auth/Login.tsx`, `resources/js/pages/Auth/Register.tsx`, `resources/js/pages/Transactions/Index.tsx`, `resources/js/pages/Estates/Index.tsx`, `resources/js/pages/Reports/Index.tsx`, `resources/js/pages/Settings/Index.tsx`

- [ ] **Step 1:** Implement shared client calculator & Rupiah formatting utilities matching server `TbsCalculatorService` rules + `localStorage` guest draft/last-price + offline pending queue.
- [ ] **Step 2:** Build `AppShell` (desktop sidebar + mobile fixed bottom nav, `min-w-0`, zero horizontal overflow, online/offline indicator badge, quick install PWA prompt).
- [ ] **Step 3:** Build all 7 pages with calm high-contrast outdoor-readable aesthetic (`#F7F8F5` canvas, `#1B5E3A` palm green accent, `>=44px` touch targets, `tabular-nums`, WhatsApp receipt share, SVG responsive charts, printable report).
- [ ] **Step 4:** Run `npm run build` and `npx tsc --noEmit` -> verify 0 TypeScript & Vite build errors.
- [ ] **Step 5:** Commit.

### Task 9: End-to-End Verification (Full Test Suite + Live Browser Responsive Audit)

- [ ] **Step 1:** Run full PHPUnit suite (`php -d extension=pdo_sqlite -d extension=sqlite3 artisan test`) -> verify 0 failures.
- [ ] **Step 2:** Seed demo reference prices & verify live server across `375x812` (Mobile), `768x1024` (Tablet), and `1440x900` (Desktop): verify `document.documentElement.scrollWidth <= window.innerWidth`, guest calculator -> WhatsApp receipt -> register -> save harvest -> ledger -> estates -> reports -> CSV export -> privacy export.
- [ ] **Step 3:** Write `walkthrough.md` and `learning_proposal.md` (for `/learn` workspace rule).
