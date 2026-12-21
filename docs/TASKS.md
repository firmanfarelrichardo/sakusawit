# Daftar Tugas & Strategi Git Branch — SawitKalkulator

> **Keputusan Arsitektur Resmi (Locked — Opsi 1):** **Laravel 12 API (Sanctum) + React Local-First SPA (IndexedDB / Dexie.js) + Capacitor (`.apk` & PWA)**.

Dokumen ini memecah seluruh pekerjaan proyek **SawitKalkulator** menjadi daftar **Git Branch** sesuai konvensi standar developer (**Conventional Branch Naming**: `docs/`, `feat/`, `refactor/`, `test/`, `ci/`, `chore/`, `release/`) lengkap dengan deskripsi, cakupan file, dependensi, dan kriteria selesai (*Definition of Done*).

---

## 1. Konvensi Branch & Alur Kerja Developer

| Prefix Branch | Tujuan Penggunaan | Contoh |
| :--- | :--- | :--- |
| `main` | Branch produksi stabil — selalu hijau (semua tes & build lulus) | `main` |
| `develop` *(opsional)* | Branch integrasi fitur sebelum rilis minor/major | `develop` |
| `docs/<topik>` | Penulisan & pembaruan dokumentasi (PRD, Arsitektur, DB, Agent) | `docs/core-project-docs` |
| `feat/<fitur>` | Penambahan fitur fungsional baru (backend API, offline DB, APK) | `feat/api-v1-sanctum-auth` |
| `refactor/<lingkup>` | Restrukturisasi kode tanpa mengurangi fungsi bisnis yang sudah ada | `refactor/frontend-standalone-spa` |
| `fix/<masalah>` | Perbaikan bug tertentu dengan regression test | `fix/offline-sync-duplicate-key` |
| `test/<lingkup>` | Penambahan cakupan pengujian integrasi, E2E, atau keamanan | `test/e2e-offline-sync-audit` |
| `ci/<lingkup>` | Otomasi CI/CD (automated tests, build Web/PWA & Android `.apk`) | `ci/github-actions-apk-build` |
| `chore/<lingkup>` | Konfigurasi, dependensi, hardening keamanan, & persiapan rilis | `chore/production-hardening-uupdp` |
| `release/vX.Y.Z` | Pembekuan versi rilis (changelog, version bump Android `versionCode`) | `release/v1.0.0` |

**Format Commit Wajib (Conventional Commits):**
`<type>(<scope>): <ringkasan singkat>` — contoh: `feat(sync): add delta pull endpoint with soft-delete tombstones`.

---

## 2. Status Pondasi yang Sudah Selesai di `main` (Tahap 0 — MVP Baseline)

Commit pondasi berikut telah selesai dan lulus 26 tes (147 assertions) di `main`:
- `ba94740` — Scaffold Laravel 12, React, Tailwind v4, PWA manifest/SW, dan docs awal.
- `91272de` — Skema database multi-tenant awal, 8 model Eloquent, dan `WorkspaceProvisioningService`.
- `ad35db9` — `TbsCalculatorService` (`bcmath` exact rounding) + 6 unit test.
- `98a7c6f` — Auth, isolasi tenant, atomic harvest ledger, Buku Kas, Laporan HPP, CSV export, dan UU PDP privacy.
- `68d8831` — UI Mobile-First React + TypeScript + PWA offline queue.

---

## 3. Breakdown Daftar Branch Pekerjaan (Evolusi ke Offline-First SaaS + Android `.apk`)

### Fase A — Dokumentasi & Sinkronisasi Skema Database

#### Branch 1: `docs/core-project-docs` *(Selesai — terintegrasi di `main`)*
- **Base Branch:** `main`
- **Status:** Selesai (`56d7a91` + sinkronisasi lock Opsi 1).
- **Deskripsi:** Menyusun dokumentasi sumber kebenaran terpusat di folder `docs/` yang mencakup `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `TASKS.md`, dan `AGENTS.md` serta menyelaraskan `README.md` dan spesifikasi awal agar seluruh keputusan produk, arsitektur Opsi 1 (Sanctum API + React Local-First SPA + Dexie + Capacitor `.apk`), skema sync, dan standar agent konsisten.
- **Daftar Pekerjaan:**
  - [x] Buat `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/TASKS.md`, `docs/AGENTS.md`.
  - [x] Selaraskan `README.md` dan dokumen `docs/superpowers/*` dengan keputusan resmi Opsi 1.
- **Kriteria Selesai (DoD):** Seluruh dokumen konsisten 100% dengan Opsi 1, link valid, dan di-commit ke `main`.

#### Branch 2: `feat/db-sync-uuid-softdelete`
- **Base Branch:** `main`
- **Deskripsi:** Menambahkan kolom `client_uuid` (UUID unik per workspace) dan `deleted_at` (`SoftDeletes`) serta indeks `updated_at` ke seluruh tabel entitas sinkronisasi (`workspaces`, `estates`, `harvest_records`, `transactions`, `transaction_categories`, `tbs_price_references`) untuk mendukung sinkronisasi offline-first dua arah tanpa bentrok ID.
- **Daftar Pekerjaan:**
  - [ ] Tulis failing test untuk pembuatan otomatis `client_uuid`, validasi unik per workspace, dan query `withTrashed()` untuk delta tombstone.
  - [ ] Buat migrasi penambahan `client_uuid`, `deleted_at`, dan indeks `(workspace_id, updated_at)`.
  - [ ] Tambahkan trait `SoftDeletes` & auto-UUID generation di model terkait; backfill UUID untuk data existing.
- **Kriteria Selesai (DoD):** Migrasi lulus di SQLite & MySQL syntax, seluruh tes lama + tes baru hijau (`phpunit`).

---

### Fase B — Decoupled REST API v1 (Laravel Sanctum + Delta Sync Engine)

#### Branch 3: `feat/api-v1-sanctum-auth`
- **Base Branch:** `feat/db-sync-uuid-softdelete`
- **Deskripsi:** Memasang **Laravel Sanctum** dan menyediakan endpoint JSON `/api/v1/auth/*` (register, login, me, logout, revoke token) serta endpoint privasi UU PDP `/api/v1/settings/*` agar Web SPA dan Android `.apk` dapat berautentikasi dengan token jangka panjang yang aman.
- **Daftar Pekerjaan:**
  - [ ] Install `laravel/sanctum`, publish migrasi `personal_access_tokens`, dan konfigurasi CORS ketat (`localhost`, `capacitor://localhost`, domain produksi).
  - [ ] Tulis feature test TDD untuk register/login/logout berbasis Bearer token, rate limiting, dan isolasi workspace.
  - [ ] Bangun `Api\V1\AuthController` dan `Api\V1\AccountPrivacyController`.
- **Kriteria Selesai (DoD):** Semua endpoint auth & UU PDP JSON lulus feature test tanpa mematahkan route web yang ada.

#### Branch 4: `feat/api-v1-domain-endpoints`
- **Base Branch:** `feat/api-v1-sanctum-auth`
- **Deskripsi:** Mengekspos resource JSON bersih untuk publik & tenant terautentikasi: referensi harga publik (`/api/v1/public/price-references`), kebun (`/api/v1/estates`), panen (`/api/v1/harvests`), kas (`/api/v1/transactions`), laporan HPP (`/api/v1/reports/summary` & `export.csv`), dengan strict workspace scoping.
- **Daftar Pekerjaan:**
  - [ ] Tulis feature test TDD anti-IDOR untuk semua resource JSON (User B akses resource User A -> `403`/`404`).
  - [ ] Implementasi API Resource serializers (`EstateResource`, `HarvestResource`, `TransactionResource`) dan controllers `/api/v1/*` dengan memakai ulang service domain (`TbsCalculatorService`, `HarvestRecorderService`, `FinancialReportService`).
- **Kriteria Selesai (DoD):** Seluruh test API domain & anti-IDOR lulus 100%.

#### Branch 5: `feat/api-v1-delta-sync`
- **Base Branch:** `feat/api-v1-domain-endpoints`
- **Deskripsi:** Membangun mesin sinkronisasi dua arah di backend (`/api/v1/sync/push` dan `/api/v1/sync/pull?since=...`) agar perangkat `.apk` offline dapat mengirim batch perubahan lokal (insert/update/soft-delete) secara idempotent dan menarik hanya data yang berubah sejak sync terakhir.
- **Daftar Pekerjaan:**
  - [ ] Tulis feature test TDD untuk: push batch panen + transaksi baru (server hitung ulang via `TbsCalculatorService`), retry `idempotency_key` ganda, resolusi konflik Last-Write-Wins, soft-delete propagation (tombstone), dan penolakan foreign UUID milik tenant lain.
  - [ ] Implementasi `App\Services\SyncService` dan `Api\V1\SyncController` dalam `DB::transaction`.
- **Kriteria Selesai (DoD):** Uji sinkronisasi multi-device dan edge-case konflik lulus 100%.

---

### Fase C — Frontend Local-First SPA (Lepas Inertia -> React SPA + Dexie IndexedDB)

#### Branch 6: `refactor/frontend-standalone-spa`
- **Base Branch:** `feat/api-v1-delta-sync`
- **Deskripsi:** Memisahkan frontend React + TypeScript dari ketergantungan server-side Inertia.js menjadi **Standalone React SPA** (menggunakan `react-router-dom` + API client token-aware) sehingga seluruh 7 halaman yang sudah kita bangun dapat dibundel menjadi aset statis untuk Web/PWA sekaligus `.apk`.
- **Daftar Pekerjaan:**
  - [ ] Tambahkan `react-router-dom` dan `src/lib/apiClient.ts` (handling Bearer token, base URL env untuk Web vs APK, error 401 auto-clear).
  - [ ] Migrasikan `AppShell` dan 7 halaman (`Calculator`, `Transactions`, `Estates`, `Reports`, `Settings`, `Login`, `Register`) dari Inertia `router`/`useForm`/`usePage` ke React Router & Auth Context.
  - [ ] Pastikan 100% desain visual responsif (`375px`, `768px`, `1440px`) tetap terjaga tanpa regresi.
- **Kriteria Selesai (DoD):** `npx tsc --noEmit` & `npm run build` sukses; seluruh halaman berfungsi penuh terhadap Laravel API `/api/v1`.

#### Branch 7: `feat/offline-local-db-dexie`
- **Base Branch:** `refactor/frontend-standalone-spa`
- **Deskripsi:** Mengimplementasikan database lokal di perangkat menggunakan **Dexie.js (IndexedDB)** sehingga Kalkulator, Buku Kas, Kebun, dan Laporan HPP membaca dan menulis langsung secara lokal — membuat seluruh aplikasi berjalan **100% offline**, termasuk mode Buku Kas Tamu Lokal tanpa login.
- **Daftar Pekerjaan:**
  - [ ] Install `dexie` dan definisikan skema `SawitLocalDb` (`estates`, `categories`, `harvest_records`, `transactions`, `price_references`, `sync_meta`) sesuai `docs/DATABASE.md`.
  - [ ] Buat `localReportEngine.ts` (perhitungan Laba/Rugi, HPP/kg, komposisi biaya, dan performa kebun langsung dari IndexedDB lokal agar Laporan HPP tetap akurat saat offline).
  - [ ] Seed 13 kategori default sawit & 1 kebun awal secara lokal saat aplikasi pertama kali dibuka tanpa internet.
- **Kriteria Selesai (DoD):** Aplikasi berfungsi penuh di mode Airplane/Offline untuk seluruh 4 menu utama (Kalkulator, Buku Kas, Kebun, Laporan).

#### Branch 8: `feat/client-sync-engine`
- **Base Branch:** `feat/offline-local-db-dexie`
- **Deskripsi:** Menghubungkan `SawitLocalDb` (Dexie) ke endpoint `/api/v1/sync/push` dan `/api/v1/sync/pull` dengan background auto-sync saat perangkat kembali online, migrasi otomatis data lokal tamu ketika user mendaftar/login, serta indikator status sinkronisasi yang ramah petani.
- **Daftar Pekerjaan:**
  - [ ] Bangun `syncEngine.ts` (auto-trigger pada event `online`, tombol manual "Sinkronkan", exponential backoff retry, locking agar tidak double-sync).
  - [ ] Tambahkan indikator UI tenang di `AppShell` (`Tersinkron`, `Menunggu Sinyal (N data)`, `Menyinkronkan...`).
  - [ ] Tulis unit/integration test alur offline create -> login -> push -> pull ke perangkat kedua.
- **Kriteria Selesai (DoD):** Data yang dibuat offline di Browser/HP A muncul utuh setelah sync dan terlihat saat login di Browser/HP B tanpa duplikasi.

---

### Fase D — Packaging Android `.apk`, Fitur Lapangan & CI/CD

#### Branch 9: `feat/mobile-capacitor-apk`
- **Base Branch:** `feat/client-sync-engine`
- **Deskripsi:** Mengintegrasikan **Capacitor** (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/preferences`, `@capacitor/share`, `@capacitor/network`) untuk membungkus bundle SPA menjadi proyek Android native yang menghasilkan file **`.apk`** (distribusi langsung) dan **`.aab`** (Google Play Store).
- **Daftar Pekerjaan:**
  - [ ] Konfigurasi `capacitor.config.ts` (`appId: id.sawitkalkulator.app`, `appName: SawitKalkulator`, `webDir`, safe-area status bar hijau `#1B5E3A`).
  - [ ] Integrasikan `@capacitor/share` untuk tombol **Kirim Nota WhatsApp** native di Android dan `@capacitor/network` untuk deteksi sinyal akurat.
  - [ ] Generate icon adaptif Android & splash screen resmi SawitKalkulator.
- **Kriteria Selesai (DoD):** `npx cap sync android` sukses tanpa error dan proyek Android siap di-build menjadi `.apk`.

#### Branch 10: `ci/github-actions-test-and-apk`
- **Base Branch:** `feat/mobile-capacitor-apk`
- **Deskripsi:** Menyiapkan pipeline CI/CD GitHub Actions otomatis: (1) menjalankan PHPUnit + TypeScript check + Vite build di setiap Pull Request, dan (2) membangun artifact **Android `.apk` & `.aab`** otomatis di cloud setiap push ke tag `release/*` atau manual dispatch (sehingga developer tidak wajib install Android Studio berat di laptop lokal).
- **Daftar Pekerjaan:**
  - [ ] Buat `.github/workflows/ci.yml` (PHP 8.2 PHPUnit + Node 22 `tsc` + `vite build`).
  - [ ] Buat `.github/workflows/android-apk.yml` (JDK 17 + Android SDK + `npx cap sync android` + `./gradlew assembleDebug` / `assembleRelease` dengan keystore dari GitHub Secrets + upload artifact `.apk`).
- **Kriteria Selesai (DoD):** Workflow tervalidasi sintaksnya dan mendokumentasikan secrets keystore yang dibutuhkan untuk signed release APK.

---

### Fase E — Fitur Pertumbuhan SaaS & Hardening Produksi

#### Branch 11: `feat/field-hardware-print-receipt`
- **Base Branch:** `feat/mobile-capacitor-apk`
- **Deskripsi:** Menambahkan dukungan fitur lapangan bernilai tambah tinggi untuk `.apk`: cetak struk nota panen via **Printer Bluetooth Thermal 58mm** (ESC/POS) dan lampiran **Foto Nota Timbang RAM** terkompresi (tersimpan lokal & opsional upload saat online).
- **Daftar Pekerjaan:**
  - [ ] Desain antarmuka abstraksi printer thermal ESC/POS 58mm dengan preview struk.
  - [ ] Tambah kompresi gambar sisi client (`<=300 KB` JPEG/WebP) + validasi MIME/magic-byte di server saat upload.
- **Kriteria Selesai (DoD):** Format struk 58mm rapi dan unggahan foto mematuhi batas keamanan upload file.

#### Branch 12: `feat/multi-role-foreman-workspace`
- **Base Branch:** `feat/api-v1-delta-sync`
- **Deskripsi:** Mengaktifkan kolaborasi multi-peran dalam 1 workspace kebun: **Pemilik (`owner`)** dengan akses penuh laporan laba/rugi, dan **Mandor (`foreman`)** yang hanya dapat mencatat panen & pengeluaran lapangan tanpa melihat total profit/saldo pemilik.
- **Daftar Pekerjaan:**
  - [ ] Tambah alur undang anggota workspace (kode undangan / email) & middleware RBAC role check.
  - [ ] Tulis feature test otorisasi penuh memastikan Mandor mendapat `403` saat mengakses endpoint laporan profit atau hapus akun/kebun.
- **Kriteria Selesai (DoD):** Seluruh tes RBAC dan isolasi role lulus 100%.

#### Branch 13: `chore/production-hardening-uupdp`
- **Base Branch:** `feat/mobile-capacitor-apk`
- **Deskripsi:** Audit keamanan akhir sebelum peluncuran publik (OWASP Top 10:2025, ASVS 5.0, UU PDP No. 27/2022): konfigurasi HTTPS/HSTS, CSP headers, backup otomatis database, halaman Kebijakan Privasi & Ketentuan Layanan publik, SEO meta tags, dan uji beban dasar.
- **Daftar Pekerjaan:**
  - [ ] Tambah halaman publik `/privacy-policy` & `/terms` berbahasa Indonesia jelas.
  - [ ] Audit seluruh env var fail-closed, CORS allowlist produksi, dan skrip backup database terjadwal.
  - [ ] Verifikasi checklist responsif final (`320px`, `375px`, `768px`, `1280px`, `1440px`, `1920px`).
- **Kriteria Selesai (DoD):** Lolos security checklist tanpa temuan Critical/High.

#### Branch 14: `release/v1.0.0`
- **Base Branch:** `main` (setelah seluruh branch target MVP + `.apk` di-merge)
- **Deskripsi:** Branch finalisasi peluncuran publik v1.0.0: pembaruan `CHANGELOG.md`, penetapan `versionName = 1.0.0` & `versionCode = 1` pada Android Gradle, smoke test penuh Web + PWA + `.apk`, serta tagging rilis `v1.0.0`.
- **Daftar Pekerjaan:**
  - [ ] Finalisasi `CHANGELOG.md` dan panduan deployment PaaS + distribusi `.apk`.
  - [ ] Jalankan seluruh test suite + build final Web & `.apk`, lalu buat tag `v1.0.0`.
- **Kriteria Selesai (DoD):** Aplikasi Web SaaS, PWA, dan file `.apk` v1.0.0 siap dibagikan ke petani sawit.

---

## 4. Ringkasan Urutan Eksekusi Branch (Dependency Map)

```mermaid
flowchart LR
    B1["docs/core-project-docs"] --> B2["feat/db-sync-uuid-softdelete"]
    B2 --> B3["feat/api-v1-sanctum-auth"]
    B3 --> B4["feat/api-v1-domain-endpoints"]
    B4 --> B5["feat/api-v1-delta-sync"]
    B5 --> B6["refactor/frontend-standalone-spa"]
    B6 --> B7["feat/offline-local-db-dexie"]
    B7 --> B8["feat/client-sync-engine"]
    B8 --> B9["feat/mobile-capacitor-apk"]
    B9 --> B10["ci/github-actions-test-and-apk"]
    B9 --> B11["feat/field-hardware-print-receipt"]
    B5 --> B12["feat/multi-role-foreman-workspace"]
    B9 --> B13["chore/production-hardening-uupdp"]
    B10 --> B14["release/v1.0.0"]
    B13 --> B14
```
