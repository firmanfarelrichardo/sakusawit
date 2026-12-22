# AGENTS.md — Panduan & Kontrak Kerja AI Agent untuk SAKU (Sawit, Analisis, Kas, Untung)

> **Keputusan Arsitektur Resmi (ADR-002 — Locked):**
> **Full-Stack TypeScript Monorepo:** **NestJS 11 API (`@sawit/api`) + Prisma 6 + `@sawit/shared` (Decimal.js + Zod) + React 19 Local-First SPA (`@sawit/web`, Dexie.js IndexedDB) + Capacitor 7 (`.apk` & PWA)**.

Dokumen ini menjadi kontrak wajib bagi setiap AI coding agent maupun developer yang mengerjakan repositori **SAKU (Sawit, Analisis, Kas, Untung)** (`c:\laragon\www\sawitkalkulator`).

---

## 1. Sumber Kebenaran Proyek (Baca Sebelum Mengubah Kode)

1. `docs/PRD.md` — Visi SaaS, persona petani sawit, rumus bisnis TBS & HPP, dan ruang lingkup fitur.
2. `docs/ARCHITECTURE.md` — ADR-002, kontrak endpoint `/api/v1/*`, alur Delta Sync, dan keamanan OWASP 2025.
3. `docs/DATABASE.md` — Skema Prisma Cloud DB & skema lokal Dexie.js (IndexedDB).
4. `docs/TASKS.md` — Daftar Git branch standar developer, status fase, dan Definition of Done.

Jika permintaan baru bertentangan dengan dokumen di atas, **sebutkan konfliknya secara eksplisit** sebelum menulis kode.

---

## 2. Konteks Environment & Perintah Verifikasi (Windows / Node.js 22)

- **Runtime:** Node.js v22+ & npm workspaces (`packages/shared`, `apps/api`, `apps/web`).
- **Build & Test Commands (Wajib Lulus Sebelum Claim Selesai):**
  ```powershell
  npm run test        # Vitest unit (@sawit/shared) + NestJS Supertest E2E (@sawit/api)
  npm run typecheck   # Strict tsc --noEmit pada @sawit/shared, @sawit/api, @sawit/web
  npm run build       # Compile shared -> api -> Vite production bundle web
  ```
- **Database Commands (`apps/api`):**
  ```powershell
  npm run db:generate # Generate Prisma Client
  npm run db:migrate  # Push/migrate schema
  npm run db:seed     # Seed referensi harga TBS publik
  ```
- **Mobile `.apk` Sync:**
  ```powershell
  npm run cap:sync    # Sinkronkan apps/web/dist ke apps/web/android
  ```
- **Catatan Dependensi Penting:**
  - Pertahankan `@vitejs/plugin-react@^5.0.0` selama proyek memakai Vite 7 (v6 mensyaratkan Vite 8).
  - Pertahankan Prisma pada `6.x` agar query engine SQLite & PostgreSQL berjalan tanpa driver adapter tambahan.
  - Selalu jalankan `npm run build -w @sawit/shared` setelah mengubah kode di `packages/shared` agar `@sawit/api` dan `@sawit/web` membaca dist terbaru.

---

## 3. Invarian Domain Sawit & Integritas Finansial (Non-Negotiable)

1. **Single Source of Truth (`@sawit/shared`):**
   - Seluruh rumus TBS (`calculateTbsHarvest`), HPP/kg (`calculateHppPerKg`), 13 kategori sawit, dan skema validasi Zod WAJIB tinggal di `packages/shared`. Jangan pernah menulis ulang rumus kalkulator terpisah di `apps/api` atau `apps/web`.
2. **Dilarang Memakai IEEE-754 Float untuk Uang:**
   - Semua kolom Rupiah di Prisma WAJIB `BigInt` (`BIGINT` SQL).
   - Semua perhitungan uang & berat WAJIB menggunakan `decimal.js` (`ROUND_HALF_UP`).
   - Konversi `BigInt` ke `number` dilakukan hanya di boundary serializer (`apps/api/src/common/serializers.ts`).
3. **Immutable Historical Price Snapshot:**
   - Setiap catatan panen menyimpan `pricePerKgSnapshot` permanen. Perubahan pada `tbs_price_references` tidak boleh pernah mengubah data panen atau arus kas masa lalu.
4. **Server-Side Authority & Atomic Idempotency:**
   - Backend selalu menghitung ulang hasil panen via `calculateTbsHarvest` (abaikan total hasil hitungan yang dikirim client).
   - Penyimpanan panen + entri Buku Kas terkait WAJIB dibungkus dalam satu `prisma.$transaction` dan dide-duplikasi menggunakan `@@unique([workspaceId, idempotencyKey])` serta `@@unique([workspaceId, clientUuid])`.
5. **Offline-First & Soft Deletes:**
   - Setiap entitas sinkronisasi WAJIB memiliki `clientUuid` (UUID v4), `updatedAt`, dan `deletedAt` (`SoftDeletes`) agar Delta Sync (`/api/v1/sync/push` & `/pull`) bekerja andal tanpa kehilangan data.

---

## 4. Aturan Keamanan SaaS & Kepatuhan (OWASP 2025 + UU PDP No. 27/2022)

1. **Zero Hardcoded Secrets & Fail-Closed:** `JWT_SECRET` minimal 32 karakter divalidasi saat boot (`requireJwtSecret()`). Jangan pernah menambahkan fallback secret seperti `|| 'dev-secret'`.
2. **Modern Crypto:** Pin algoritma JWT ke `HS256`. Hash password menggunakan `node:crypto` `scrypt` + salt CSPRNG dan verifikasi dengan `crypto.timingSafeEqual`.
3. **Isolasi Multi-Tenant Ketat (Anti-IDOR):** Seluruh query, update, delete, sync, ekspor CSV, dan ekspor JSON UU PDP wajib memfilter `workspaceId: auth.workspace.id`. Foreign key `estateUuid` dan `categorySlug` wajib diverifikasi berada di workspace pemanggil.
4. **Input/Output Safety:** Semua payload API wajib melewati `ZodValidationPipe`. Netralisasi sel teks CSV dari formula injection (`=`, `+`, `-`, `@`).
5. **Privasi UU PDP:** Pastikan endpoint `GET /api/v1/settings/export-data` dan `DELETE /api/v1/settings/account` selalu mencakup setiap tabel baru yang menyimpan data pengguna.

---

## 5. Standar UI/UX Mobile-First Lapangan

- **Zero Horizontal Overflow:** Verifikasi `document.documentElement.scrollWidth <= window.innerWidth` pada `375x812` (Mobile), `768x1024` (Tablet), dan `1440x900` (Desktop).
- **100% Offline-Capable:** Seluruh 4 menu utama (Kalkulator, Buku Kas, Kebun, Laporan) harus tetap responsif saat mode offline melalui Dexie.js lokal.
- **Ergonomi Outdoor:** Target sentuh `>=44px`, kontras tinggi (`#F7F8F5` canvas, `#FFFFFF` surface, `#1B5E3A` palm accent), dan `tabular-nums` untuk seluruh angka finansial/berat.

---

## 6. Protokol TDD & Git Workflow

1. **TDD (Red -> Green -> Refactor):** Tulis test gagal terlebih dahulu, verifikasi gagal karena alasan tepat, implementasi minimal hingga hijau, baru refactor.
2. **Satu Branch per Tugas:** Ikuti konvensi di `docs/TASKS.md`.
3. **Commit & Pull Request Wajib Bahasa Indonesia:** Seluruh pesan commit (subjek & body) serta Pull Request (judul, deskripsi, ringkasan, dan catatan verifikasi) **WAJIB menggunakan Bahasa Indonesia** dengan prefix Conventional Commits standar (`feat`, `fix`, `docs`, `refactor`, `test`, `ci`, `chore`). Contoh: `feat(sync): tambahkan deduplikasi kebun bawaan saat sinkronisasi pertama`. Istilah teknis/kode baku tetap ditulis apa adanya.
4. **Verification Before Completion:** Jangan pernah mengklaim selesai tanpa output nyata terbaru dari `npm run test`, `npm run typecheck`, `npm run build`, dan cek browser live jika mengubah UI.
