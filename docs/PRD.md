# PRD — SawitKalkulator (Public Multi-Tenant SaaS + Offline-First Mobile App)

- **Produk:** SawitKalkulator — Kalkulator Panen TBS & Manajemen Keuangan Petani Sawit
- **Versi Dokumen:** 2.1 (Keputusan Arsitektur Resmi — Opsi 1 Disetujui)
- **Tanggal:** 2026-12-21
- **Model Layanan:** **Public Multi-Tenant SaaS (Software as a Service)** — berjalan di atas infrastruktur PaaS/VPS.
- **Tech Stack Resmi (Locked):** **Laravel 12 API (Sanctum) + React Local-First SPA (IndexedDB / Dexie.js) + Capacitor (`.apk` & PWA)**.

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
- **Peran PaaS:** PaaS (Railway, Laravel Cloud, Render, Managed PostgreSQL/MySQL) dipakai sebagai **infrastruktur hosting/platform** tempat backend SaaS dijalankan, bukan produk yang dijual ke petani.

---

## 3. Target Persona Pengguna

| Persona | Profil Lapangan | Kebutuhan Utama | Fase Target |
| :--- | :--- | :--- | :--- |
| **Petani Swadaya / Pemilik Kebun** | Lahan 1–10 Ha, pakai HP Android, jual ke RAM/tengkulak | Hitung cepat hasil panen harga harian, kirim nota WA ke keluarga/pekerja, catat pupuk & tahu laba bersih + HPP/kg | **MVP (Fase 1–2)** |
| **Pemilik Kebun Multi-Blok + Mandor** | Punya >1 kebun/blok, dibantu mandor lapangan | Mandor input panen & upah secara offline di kebun tanpa melihat total profit pemilik | **Fase 3** |
| **RAM / Pengepul / KUD Sawit** | Menimbang TBS dari puluhan petani mitra | Nota timbang cepat (cetak Bluetooth 58mm / WA), rekap kasbon petani, laporan kolektif | **Fase 4** |

---

## 4. Lingkup Fitur (Functional Requirements)

### 4.1 Kalkulator Hasil Panen TBS (Public & Offline-First)
- **Akses Publik Tanpa Login (Guest Mode):** Pengguna baru langsung dapat menghitung panen di halaman utama maupun di `.apk` tanpa wajib mendaftar terlebih dahulu.
- **Input Harga Dinamis:**
  - Input manual bebas `Rp/kg` kapan saja.
  - Memori otomatis harga terakhir yang dipakai perangkat.
  - Chip isi cepat dari **Referensi Harga Daerah** dan **Riwayat Harga Pribadi/RAM**.
- **Rumus Perhitungan TBS Realistis:**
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
  - **1-Klik Kirim Nota ke WhatsApp** & **Salin Teks Nota** (berjalan penuh saat offline untuk salin).
  - *(Fase Mobile Native)* Cetak struk via printer Bluetooth thermal 58mm & lampirkan foto nota timbang RAM.

### 4.2 Manajemen Pemasukan & Pengeluaran (Buku Kas Kebun)
- **Integrasi 1-Klik dari Kalkulator:** Menyimpan hasil panen otomatis mencatat 1 pemasukan (`Penjualan TBS`) dan hingga 4 pos pengeluaran biaya panen terkait secara atomik (tanpa input ulang).
- **Immutability Harga Historis:** Setiap catatan panen menyimpan **`price_per_kg_snapshot`** permanen. Perubahan harga TBS hari ini tidak pernah mengubah laporan keuangan panen masa lalu.
- **Pencatatan Kas Manual:** Tambah/edit/hapus pemasukan (Brondolan, Subsidi, Lainnya) dan pengeluaran khas sawit (Pupuk NPK/Urea/KCl/Dolomit, Herbisida/Semprot, Babat/Pruning/Piringan, Alat Kebun, BBM, Cicilan/PBB, Kasbon).
- **Filter & Pencarian:** Filter berdasarkan rentang tanggal/rotasi panen, tipe kas (Pemasukan/Pengeluaran), dan kebun spesifik.

### 4.3 Manajemen Multi-Kebun / Blok
- Tambah, ubah, arsipkan/hapus beberapa lokasi kebun (Nama kebun/blok, Luas dalam Hektar, Jumlah pokok/pohon, Tahun tanam, Lokasi desa/kecamatan).
- Melihat akumulasi total panen (kg) dan hasil bersih per kebun.

### 4.4 Laporan Keuangan, Analisis HPP & Tren Harga
- Ringkasan **Laba/Rugi Bersih**, Total Pemasukan, Total Pengeluaran per periode (rotasi, bulan, kuartal, tahun) dan per kebun.
- **HPP Sawit per Kg (Titik Impas):** `Total Pengeluaran Periode ÷ Total Kg Panen Netto` dibandingkan dengan **Harga Jual Rata-rata** untuk menampilkan **Margin Bersih per Kg**.
- **Produktivitas (Yield):** `Ton TBS Netto ÷ Luas Kebun (Ha)`.
- Grafik arus kas bulanan, komposisi pengeluaran per kategori, perbandingan antar kebun, dan log tren harga TBS.
- Ekspor laporan ke **CSV (kompatibel Excel Indonesia)** dan **Cetak / Simpan PDF**.

### 4.5 Mode Offline Penuh & Aplikasi Android (`.apk`)
- Seluruh menu utama (Kalkulator, Buku Kas, Kebun, Laporan HPP) dapat diakses dan diisi **100% tanpa koneksi internet** menggunakan database lokal perangkat.
- Mode Tamu Lokal di `.apk` mengizinkan petani mencatat buku kas lokal terlebih dahulu, lalu mem-backup seluruh data ke akun cloud begitu mereka mendaftar/masuk.
- **Sinkronisasi Dua Arah Otomatis (Delta Sync):** Perubahan offline dikirim dan disinkronkan otomatis saat sinyal kembali tanpa duplikasi data.

### 4.6 Privasi, Keamanan & Kepatuhan (UU PDP No. 27/2022)
- Isolasi penuh antar pengguna/tenant (`workspace_id`).
- Hak Subjek Data mandiri: **Ekspor seluruh data pribadi (JSON)** dan **Hapus Akun & Data Permanen** dengan verifikasi kata sandi.
- Pencatatan audit log untuk aksi sensitif (registrasi, login, penghapusan data, ekspor data).

---

## 5. Non-Functional Requirements (NFR)

| Aspek | Target Terukur |
| :--- | :--- |
| **Presisi Finansial** | 0 selisih pembulatan floating-point; seluruh uang memakai integer Rupiah (`BIGINT`) dan aritmetika presisi (`bcmath` di server, exact integer half-up di client). |
| **Kinerja Lapangan** | Kalkulator merespons `<50ms` secara lokal; ukuran bundle web/APK ringan dan cepat dibuka di Android RAM 2–3 GB. |
| **Responsivitas UI** | Zero horizontal overflow (`scrollWidth <= innerWidth`) dari `320px` hingga `>=1920px`; target sentuh tombol & input `>=44px`; kontras tinggi terbaca di luar ruangan. |
| **Keamanan (OWASP 2025)** | Anti-IDOR/BOLA pada seluruh endpoint, server-side recalculation, rate-limiting auth/sync, CSV formula-injection guard, token auth terenkripsi (Sanctum), dan security headers. |
| **Keandalan Offline** | Zero data loss saat sinyal putus-nyambung berkat `client_uuid` + `idempotency_key` + delta sync berbasis `updated_at` & `deleted_at`. |

---

## 6. Strategi Monetisasi SaaS (Bertahap)

1. **Gratis Petani (`free` — Aktif di MVP):** Kalkulator TBS penuh, mode offline, 1–2 kebun, buku kas harian, laporan dasar, share WA.
2. **Pro Juragan (`pro` — Fase 4):** Multi-kebun tanpa batas, analisis HPP multi-tahun, ekspor PDF/Excel lengkap, akses 1–3 Mandor lapangan, cetak struk Bluetooth, backup cloud otomatis.
3. **Koperasi / RAM (`ram_business` — Fase 4+):** Manajemen puluhan petani mitra, nota timbang massal berlogo RAM, buku kasbon mitra otomatis.

---

## 7. Non-Goals (Bukan Cakupan Saat Ini)

- Sistem ERP pabrik pengolahan CPO (PKS) atau integrasi jembatan timbang industri skala pabrik.
- Akuntansi double-entry rumit (jurnal umum, neraca saldo PSAK) yang menyulitkan petani lapangan.
- Layanan pinjaman dana/fintech atau marketplace jual-beli pupuk.

---

## 8. Indikator Keberhasilan (Success Metrics)

- Petani dapat menyelesaikan 1 hitungan panen lengkap + kirim nota WA dalam **<30 detik**.
- 100% alur Kalkulator, Buku Kas, Kebun, dan Laporan berjalan lancar dalam mode Airplane/Offline pada `.apk`.
- Konversi pengguna kalkulator publik ke akun Buku Kas cloud berjalan mulus tanpa kehilangan draft hitungan.
