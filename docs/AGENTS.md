# AGENTS.md — Panduan & Kontrak Kerja AI Agent untuk SawitKalkulator

> **Keputusan Arsitektur Resmi (Locked — Opsi 1):**
> **Laravel 12 API (Sanctum) + React Local-First SPA (IndexedDB / Dexie.js) + Capacitor (`.apk` & PWA)**.
> **Aturan Transisi:** Jangan menambah halaman atau fitur baru yang bergantung pada Inertia.js. Seluruh fitur baru wajib menargetkan REST/Sync API `/api/v1/*` (Laravel Sanctum) + Local-First React SPA (Dexie.js) agar kompatibel penuh dengan Web PWA dan Android `.apk` offline.

Dokumen ini menjadi kontrak wajib bagi setiap AI coding agent maupun developer yang mengerjakan repositori **SawitKalkulator** (`c:\laragon\www\sawitkalkulator`).

---

## 1. Sumber Kebenaran Proyek (Baca Sebelum Mengubah Kode)

Sebelum merancang atau memodifikasi fitur apa pun, selalu baca dokumen yang relevan di folder `docs/`:
1. `docs/PRD.md` — Visi produk, persona petani sawit, rumus bisnis TBS & HPP, dan ruang lingkup fitur.
2. `docs/ARCHITECTURE.md` — Arsitektur berkelanjutan (Laravel 12 API + React Local-First SPA + Capacitor `.apk` + Delta Sync).
3. `docs/DATABASE.md` — Skema multi-tenant cloud, tipe data presisi, serta skema lokal IndexedDB (Dexie.js).
4. `docs/TASKS.md` — Daftar branch standar, dependensi antar branch, dan Definition of Done.

Jika permintaan baru bertentangan dengan salah satu dokumen di atas, **sebutkan konfliknya secara eksplisit** kepada pengguna sebelum menulis kode.

---

## 2. Konteks Environment Lokal (Windows / Laragon)

- **PHP Runtime:** PHP 8.2.30 (Laragon). `php.ini` bawaan Laragon tidak mengaktifkan `pdo_sqlite` secara default, dan `php artisan test` menjalankan child process yang **tidak mewarisi** flag `-d`.
- **Perintah Wajib Menjalankan Test (SQLite `:memory:`):**
  ```powershell
  php -d extension=pdo_sqlite -d extension=sqlite3 vendor/bin/phpunit
  ```
- **Perintah Artisan / Dev Server Lokal (SQLite):**
  ```powershell
  php -d extension=pdo_sqlite -d extension=sqlite3 artisan migrate --seed
  php -d extension=pdo_sqlite -d extension=sqlite3 -S 127.0.0.1:8000 -t public
  ```
  *(Jika `.env` diubah ke `DB_CONNECTION=mysql` dengan Laragon MySQL aktif, perintah `php artisan` standar dapat dijalankan langsung tanpa flag `-d`.)*
- **Frontend Toolchain:**
  - Node 22 + Vite 7 + Tailwind CSS v4 + TypeScript 6.
  - Pertahankan `@vitejs/plugin-react` di versi `^5.0.0` selama proyek memakai Vite 7 (v6 mewajibkan Vite 8).
  - TypeScript 6 tidak mengizinkan `baseUrl` di `tsconfig.json`; pertahankan `paths` relatif (`./resources/js/*` atau `./src/*`) beserta `vite-env.d.ts`.
  - Verifikasi frontend wajib menggunakan `npx tsc --noEmit` dan `npm run build`.

---

## 3. Invarian Domain Sawit & Integritas Finansial (Non-Negotiable)

1. **Dilarang Memakai Floating-Point untuk Uang:**
   - Semua kolom Rupiah di database WAJIB `BIGINT` (Rupiah bulat).
   - Semua perhitungan uang di backend WAJIB melewati `App\Services\TbsCalculatorService` (`bcmath` + pembulatan `HALF_UP`).
   - Semua kolom berat (kg), luas (Ha), dan sortasi (%) WAJIB `DECIMAL(10,2)` / `DECIMAL(5,2)`.
2. **Harga Historis Bersifat Immutable (`price_per_kg_snapshot`):**
   - Perubahan atau penghapusan pada `tbs_price_references` **tidak boleh pernah** mengubah nominal pemasukan atau laporan panen historis di `harvest_records` maupun `transactions`.
3. **Otoritas Perhitungan di Server:**
   - Jangan pernah mempercayai kolom hasil hitungan (`net_weight_kg`, `gross_revenue_idr`, `net_revenue_idr`) yang dikirim oleh client. Selalu hitung ulang dari input mentah di backend.
4. **Atomicity & Idempotency:**
   - Penyimpanan panen dan entri Buku Kas turunannya WAJIB berada di dalam satu `DB::transaction`.
   - Seluruh operasi write yang berasal dari client offline/mobile WAJIB mendukung `client_uuid` dan `idempotency_key` unik per `workspace_id` untuk mencegah duplikasi saat sinyal putus-nyambung.
5. **Offline-First & Soft Deletes:**
   - Pada fase API & Sync, setiap tabel sinkronisasi menggunakan `SoftDeletes` (`deleted_at`) dan indeks `(workspace_id, updated_at)` agar delta pull dapat menyebarkan penghapusan ke perangkat lain.

---

## 4. Aturan Keamanan SaaS & Kepatuhan (OWASP 2025 + UU PDP No. 27/2022)

1. **Isolasi Multi-Tenant Ketat (Anti-IDOR/BOLA):**
   - Setiap query, route-bound update/delete, sinkronisasi, ekspor CSV, dan ekspor JSON UU PDP WAJIB memverifikasi kepemilikan `workspace_id` milik user terautentikasi (`403`/`404` untuk akses lintas tenant).
   - Validasi setiap foreign key (`estate_id`, `category_id`, `estate_uuid`, `category_uuid`) dengan `Rule::exists(...)->where('workspace_id', $workspace->id)`.
2. **Keamanan Input & Output:**
   - Gunakan `FormRequest` / skema validasi ketat; jangan pernah memakai `$guarded = []` atau menerima field liar.
   - Sanitasi sel teks pada ekspor CSV terhadap formula injection (`=`, `+`, `-`, `@`).
   - Jangan pernah hardcode API key, secret, password, atau token; jangan pernah log password/token ke `audit_logs` maupun file log.
3. **Privasi UU PDP:**
   - Pertahankan fungsi ekspor data subjek (`export-data`) dan hapus akun permanen (`account.destroy`) tetap teruji setiap kali ada tabel/fitur baru yang menyimpan data pengguna.

---

## 5. Standar UI/UX Mobile-First Lapangan

1. **Responsif & Zero Overflow:** Setiap layar wajib bersih dari horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`) pada `320px–430px` (Android pemula), `768px` (tablet), `1280px` (laptop), dan `1440px–1920px` (desktop/ultrawide).
2. **Ergonomi Petani di Luar Ruangan:**
   - Target sentuh tombol dan input minimal `44px`.
   - Kontras tinggi (kanvas hangat `#F7F8F5`, permukaan putih `#FFFFFF`, aksen utama hijau sawit `#1B5E3A`, garis hairline `1px`).
   - Gunakan `tabular-nums` untuk seluruh angka Rupiah, kg, persentase, dan HPP/kg.
3. **Guest-First:** Kalkulator TBS utama harus selalu bisa dibuka dan dihitung langsung tanpa login.

---

## 6. Protokol Eksekusi, TDD & Git Workflow

1. **Satu Branch per Tugas:** Selalu buat branch baru sesuai daftar di `docs/TASKS.md` (format `feat/...`, `refactor/...`, `fix/...`, `docs/...`, `ci/...`, `chore/...`). Jangan mencampur refaktor besar dengan fitur baru dalam 1 branch.
2. **TDD (Red -> Green -> Refactor):** Tulis test yang gagal dulu, verifikasi gagal karena alasan yang tepat, tulis implementasi minimal hingga hijau, lalu rapikan.
3. **Verification Before Completion:** Jangan pernah mengklaim selesai sebelum menjalankan perintah verifikasi penuh dan membaca output aslinya:
   - Backend: `php -d extension=pdo_sqlite -d extension=sqlite3 vendor/bin/phpunit` (`0 failures`)
   - Frontend: `npx tsc --noEmit` dan `npm run build` (`exit 0`)
   - UI (jika mengubah tampilan): cek live viewport `375x812`, `768x1024`, dan `1440x900` dengan `scrollWidth <= innerWidth` dan `0` console error.
4. **Conventional Commits:** Commit kecil, fokus, dengan pesan deskriptif sesuai konvensi (`feat(...)`, `fix(...)`, `refactor(...)`, `docs(...)`, `test(...)`, `ci(...)`, `chore(...)`).
