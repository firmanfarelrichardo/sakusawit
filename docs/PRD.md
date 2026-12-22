# PRD — SAKU (Sawit, Analisis, Kas, Untung)

- **Produk:** SAKU (Sawit, Analisis, Kas, Untung) — Kalkulator Panen TBS & Manajemen Keuangan Petani Sawit (Public Multi-Tenant SaaS + Offline-First Mobile App)
- **Versi Dokumen:** 3.0 (Keputusan Arsitektur Final — ADR-002 NestJS TypeScript Monorepo)
- **Tanggal:** 2026-12-21
- **Model Layanan:** **Public Multi-Tenant SaaS (Software as a Service)** — berjalan di atas infrastruktur PaaS/VPS.
- **Tech Stack Resmi (Locked):** **NestJS 11 API + Prisma 6 + `@sawit/shared` (Decimal.js + Zod) + React 19 Local-First SPA (Dexie.js IndexedDB) + Capacitor 7 (`.apk` & PWA)**.

---

## 1. Latar Belakang & Masalah

Petani kelapa sawit di Indonesia (khususnya petani swadaya dan plasma) menghadapi 4 masalah lapangan yang berulang setiap rotasi panen (10–15 hari sekali):

1. **Harga TBS per kilogram selalu berubah-ubah:** Harga berbeda antar provinsi/kabupaten, antar pabrik kelapa sawit (PKS) dan pengepul/RAM, bahkan berubah harian.
2. **Perhitungan hasil panen tidak sesederhana `berat × harga`:** Di lapangan terdapat potongan tara (kg), potongan sortasi/refaksi (%), upah panen (dodos/egrek per kg, per janjang, atau borongan), ongkos langsir, muat & angkut truk, hingga potongan kasbon RAM.
3. **Arus kas kebun tidak terukur:** Pemasukan panen sering tercampur dengan keuangan rumah tangga, sementara biaya besar musiman (pupuk NPK/Urea/KCl/Dolomit, herbisida, babat/pruning, perbaikan alat) jarang dicatat. Akibatnya petani tidak mengetahui **laba bersih riil** maupun **HPP (Harga Pokok Produksi) per kg** sebagai titik impas saat harga sawit turun.
4. **Sinyal internet tidak stabil di area perkebunan:** Mayoritas petani menggunakan HP Android kelas menengah-bawah di lokasi kebun yang sering kehilangan sinyal (3G lemah / blank spot). Aplikasi web yang 100% bergantung pada koneksi online gagal dipakai di lapangan.

---

## 2. Visi Produk & Posisi Model Layanan (SaaS vs PaaS)

- **Visi:** Menjadi buku kas dan kalkulator panen standar bagi petani sawit Indonesia yang bisa langsung dipakai secara publik, bekerja **100% offline** (baik di Web/PWA maupun aplikasi Android `.apk`), dan tersinkronisasi aman ke cloud saat terhubung internet.
- **Level Produk:** **SaaS (Software as a Service)** — aplikasi siap pakai untuk pengguna akhir (petani, pemilik kebun, mandor, pengepul/RAM, koperasi/KUD).
- **Peran PaaS:** PaaS gratis tanpa kartu kredit (**Vercel** Hobby + **Supabase** Free PostgreSQL) dipakai sebagai **infrastruktur hosting/platform** tempat frontend SPA/PWA dan backend NestJS Serverless dijalankan, bukan produk yang dijual ke petani.

---

## 3. Target Persona Pengguna

| Persona | Profil Lapangan | Kebutuhan Utama | Fase Target |
| :--- | :--- | :--- | :--- |
| **Petani Swadaya / Pemilik Kebun** | Lahan 1–10 Ha, pakai HP Android, jual ke RAM/tengkulak | Hitung cepat hasil panen harga harian, kirim nota WA ke keluarga/pekerja, catat pupuk & tahu laba bersih + HPP/kg (tetap jalan offline) | **v1.0 (Aktif)** |
| **Pemilik Kebun Multi-Blok + Mandor** | Punya >1 kebun/blok, dibantu mandor lapangan | Mandor input panen & upah secara offline di kebun tanpa melihat total profit pemilik | **Fase 2** |
| **RAM / Pengepul / KUD Sawit** | Menimbang TBS dari puluhan petani mitra | Nota timbang cepat (cetak Bluetooth 58mm / WA), rekap kasbon petani, laporan kolektif | **Fase 3** |

---

## 4. Lingkup Fitur (Functional Requirements)

### 4.1 Kalkulator Hasil Panen TBS (Public & 100% Offline-First)
- **Akses Publik Tanpa Login (Guest Mode Lokal):** Pengguna baru langsung dapat menghitung panen dan bahkan mencatat Buku Kas secara lokal di perangkat (Web/PWA/`.apk`) tanpa wajib mendaftar terlebih dahulu.
- **Input Harga Dinamis:**
  - Input manual bebas `Rp/kg` kapan saja.
  - Memori otomatis harga terakhir yang dipakai perangkat.
  - Chip isi cepat dari **Referensi Harga Daerah** dan **Riwayat Harga Pribadi/RAM**.
- **Rumus Perhitungan TBS Realistis (1 Sumber Kebenaran di `@sawit/shared`):**
  - `Berat Setelah Tara = max(0, Bruto kg - Tara kg)`
  - `Potongan Sortasi (kg) = round(Berat Setelah Tara × Sortasi %, 2)`
  - `Berat Bersih / Netto (kg) = max(0, Berat Setelah Tara - Potongan Sortasi)`
  - `Pendapatan Kotor (Rp) = round_half_up(Netto kg × Harga per kg)`
  - Biaya Langsung Panen (opsional):
    - Upah panen (dodos/egrek): mode `Rp/kg Netto`, `Rp/Janjang`, atau `Borongan (Rp)`.
    - Ongkos langsir: mode `Rp/kg Netto` atau `Borongan (Rp)`.
    - Muat & angkut truk: mode `Rp/kg Netto` atau `Borongan (Rp)`.
    - Potongan lain / kasbon RAM / iuran jalan (`Rp`).
  - `Pendapatan Bersih (Rp) = Pendapatan Kotor - Total Biaya Panen` (mendukung nilai negatif bila kasbon melebihi hasil panen, dengan peringatan visual).
  - Metrik Agronomi: **BJR (Berat Janjang Rata-rata)** = `Bruto / Jumlah Janjang`, **Harga Efektif/kg** = `Pendapatan Bersih / Netto`.
- **Distribusi Nota Lapangan:**
  - **1-Klik Kirim Nota ke WhatsApp** (mendukung `@capacitor/share` native di Android + fallback `wa.me` di web) & **Salin Teks Nota**.
  - *(Fase Hardware)* Cetak struk via printer Bluetooth thermal 58mm & lampirkan foto nota timbang RAM.

### 4.2 Manajemen Pemasukan & Pengeluaran (Buku Kas Kebun Offline-First)
- **Integrasi 1-Klik dari Kalkulator:** Menyimpan hasil panen otomatis mencatat 1 pemasukan (`Penjualan TBS`) dan hingga 4 pos pengeluaran biaya panen terkait secara atomik (baik di Dexie lokal maupun di Prisma `$transaction` server).
- **Immutability Harga Historis:** Setiap catatan panen menyimpan **`pricePerKgSnapshot`** permanen. Perubahan harga TBS hari ini tidak pernah mengubah laporan keuangan panen masa lalu.
- **Pencatatan Kas Manual:** Tambah/hapus pemasukan (Brondolan, Subsidi, Lainnya) dan pengeluaran khas sawit (Pupuk NPK/Urea/KCl/Dolomit, Herbisida/Semprot, Babat/Pruning/Piringan, Alat Kebun, BBM, Cicilan/PBB, Kasbon).

### 4.3 Manajemen Multi-Kebun / Blok
- Tambah, ubah, dan hapus beberapa lokasi kebun (Nama kebun/blok, Luas dalam Hektar, Jumlah pokok/pohon, Tahun tanam, Lokasi desa/kecamatan) beserta ringkasan akumulasi panen per kebun.

### 4.4 Laporan Keuangan, Analisis HPP & Tren Harga
- Ringkasan **Laba/Rugi Bersih**, Total Pemasukan, Total Pengeluaran per periode dan per kebun — dihitung instan baik di perangkat lokal (offline) maupun di server API.
- **HPP Sawit per Kg (Titik Impas):** `Total Pengeluaran Periode ÷ Total Kg Panen Netto` dibandingkan dengan **Harga Jual Rata-rata** untuk menampilkan **Margin Bersih per Kg**.
- **Produktivitas (Yield):** `Ton TBS Netto ÷ Luas Kebun (Ha)`.
- Grafik arus kas bulanan, komposisi pengeluaran per kategori, perbandingan antar kebun, dan log tren harga TBS.
- Ekspor laporan ke **CSV (kompatibel Excel Indonesia, aman dari CSV formula injection)** dan **Cetak / Simpan PDF**.

### 4.5 Sinkronisasi Offline Dua Arah & Android `.apk`
- Seluruh menu utama bekerja **100% tanpa internet** menggunakan **Dexie.js (IndexedDB)**.
- Ketika petani mendaftar/masuk akun, seluruh catatan lokal otomatis di-push ke backend NestJS via **Delta Sync (`/api/v1/sync/push` & `/pull`)** tanpa duplikasi (`clientUuid` + `idempotencyKey` + soft-delete `deletedAt`).

### 4.6 Privasi, Keamanan & Kepatuhan (UU PDP No. 27/2022)
- Isolasi penuh antar tenant (`workspaceId`).
- Hak Subjek Data mandiri: **Ekspor seluruh data pribadi (JSON)** dan **Hapus Akun & Data Permanen** dengan verifikasi kata sandi (`scrypt` + `timingSafeEqual`).
- Pencatatan audit log untuk aksi sensitif (`audit_logs`).

---

## 5. Non-Functional Requirements (NFR)

| Aspek | Target Terukur |
| :--- | :--- |
| **Presisi Finansial** | 0 selisih pembulatan floating-point; seluruh uang memakai integer Rupiah (`BigInt` di SQL) dan `decimal.js` (`ROUND_HALF_UP`) di `@sawit/shared` yang dipakai identik oleh backend & frontend. |
| **Kinerja Lapangan** | Kalkulator & Buku Kas lokal merespons `<50ms` tanpa jaringan; bundle produksi ringkas dan lancar di Android RAM 2–3 GB. |
| **Responsivitas UI** | Zero horizontal overflow (`scrollWidth <= innerWidth`) dari `320px` hingga `>=1920px`; target sentuh `>=44px`; kontras tinggi terbaca di luar ruangan. |
| **Keamanan (OWASP 2025)** | Anti-IDOR/BOLA pada seluruh endpoint, server-side recalculation, `HS256` JWT fail-closed (`JWT_SECRET >= 32 chars`), `scrypt` + `timingSafeEqual`, Zod strict stripping, Helmet, CORS allowlist, Throttler rate limiting. |

---

## 6. Strategi Monetisasi SaaS (Bertahap)

1. **Gratis Petani (`free` — Aktif):** Kalkulator TBS penuh, mode offline penuh, buku kas harian, laporan HPP, share WA, backup cloud.
2. **Pro Juragan (`pro` — Fase 2):** Multi-role Mandor, analisis HPP multi-tahun, cetak struk Bluetooth 58mm, arsip foto nota timbang.
3. **Koperasi / RAM (`ram_business` — Fase 3):** Manajemen puluhan petani mitra, nota timbang massal berlogo RAM, buku kasbon mitra otomatis.
