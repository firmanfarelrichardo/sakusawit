# Design System: SAKU (Sawit, Analisis, Kas, Untung)

> **Single Source of Truth** untuk gaya visual, palet warna, tipografi, komponen, dan tata letak di seluruh aplikasi **SAKU** (`@sawit/web` — Web/PWA & Android `.apk` Capacitor 7).
>
> **Arah Visual:** *Botanical Liquid Glass* — permukaan kaca buram tembus pandang (*frosted liquid glass*) dengan bingkai *specular* putih lembut yang mengambang di atas kanvas *aurora mesh* berbahan dasar **hijau pastel lembut** berpadu aksen biru kabut, kuning limau pastel, dan persik hangat. Dirancang agar tetap **ringan di Android RAM 2–3 GB**, **terbaca jelas di luar ruangan (kebun)**, dan **konsisten dari layar `320px` hingga desktop `>=1920px`**.

---

## 1. Visual Theme & Atmosphere

- **Mood & Karakter:** Segar, tenang, organik, dan presisi. Menggabungkan kejernihan aplikasi finansial modern (*Reference 1: Mobile Fintech Cards*), kedalaman fisik bilah navigasi *liquid glass* yang mengambang (*Reference 2: Floating Glass Pill*), dan nuansa botani alami yang lapang (*Reference 3: Botanical Frosted Workspace*).
- **Filosofi Material (*Liquid Glass*):**
  - Antarmuka terdiri dari lapisan kaca semi-transparan bertingkat di atas latar gradasi *mesh* hijau pastel yang lembut.
  - Setiap kartu dan bilah navigasi memiliki **pantulan tepi atas (*specular rim*)** `1px` putih semi-transparan serta bayangan difus bernuansa hijau hutan yang sangat halus—memberi kesan mengambang tanpa terlihat berat atau ramai.
- **Kepadatan & Ritme (*Density & Variance*):**
  - **Mobile/Lapangan:** *Daily App Balanced* (kepadatan 5/10) — ruang napas cukup, angka utama besar dan cepat dipindai dengan satu tangan.
  - **Desktop/Laporan:** *Asymmetric Workspace* — memisahkan panel input dan panel hasil/struk secara berdampingan agar petani tidak perlu menggulir bolak-balik.

---

## 2. Color Palette & Roles

**Aturan Utama:** Warna dasar kanvas dan identitas sistem adalah **hijau pastel yang lembut**, dipadukan secara harmonis dengan **kuning limau pastel**, **biru kabut (*mist blue*)**, dan **persik hangat (*warm blush*)** sebagai aksen pendukung yang menenangkan mata. **Dilarang menggunakan hitam murni (`#000000`)** atau efek *neon glow*.

### 2.1 Kanvas & Latar Aurora Mesh (Base Soft Pastel Green + Airy Multi-Pastel Blend)
| Nama Deskriptif | Kode Hex / RGBA | Peran Fungsional |
| :--- | :--- | :--- |
| **Airy Mint Canvas** | `#F3FAF5` | Latar dasar hijau pastel sangat lembut & terang agar antarmuka terasa bersih dan nyaman di mata. |
| **Soft Pastel Mint** | `rgba(180, 236, 204, 0.48)` | Awan warna hijau pastel utama (tengah-atas & kiri-bawah) sebagai identitas botani sawit. |
| **Whisper Pastel Lime** | `rgba(234, 246, 188, 0.48)` | Awan kuning-limau pastel halus (kanan-atas) untuk kesan cerah tanpa mencolok. |
| **Mist Periwinkle Sky** | `rgba(196, 216, 254, 0.46)` | Awan biru-lavender pastel sangat tipis (kiri-atas) ala referensi *Holdfast*. |
| **Delicate Rose Blush** | `rgba(252, 216, 230, 0.46)` | Awan merah muda-persik pastel lembut (kanan-tengah & bawah) untuk transisi warna hangat yang tenang. |

### 2.2 Permukaan Liquid Glass (3 Tingkat Kedalaman Refraktis)
| Tingkat Kaca | Background Fill | Backdrop Filter | Border & Specular Bevel | Shadow | Peran |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tier 1 — Liquid Glass Card** | `linear-gradient(145deg, rgba(255,255,255,0.56), rgba(255,255,255,0.34) 55%, rgba(255,255,255,0.48))` | `blur(24px) saturate(190%)` | `1px solid rgba(255,255,255,0.74)` + *top-left white sheen* & *bottom-right sage bevel* | `0 18px 42px -14px rgba(19, 44, 30, 0.14)` | Kartu utama (Kalkulator, Buku Kas, Kebun, Laporan) yang memperlihatkan bias warna *mesh* di baliknya. |
| **Tier 2 — Floating Liquid Pill** | `linear-gradient(180deg, rgba(255,255,255,0.58), rgba(255,255,255,0.32))` | `blur(28px) saturate(210%)` | `1px solid rgba(255,255,255,0.82)` + kilau lensa kaca atas (`inset 0 2px 2px rgba(255,255,255,0.96)`) | `0 18px 44px -10px rgba(19, 44, 30, 0.18)` | Bilah navigasi kapsul mengambang (*Bottom Nav Mobile* & *Top Pill Nav Desktop*). |
| **Tier 3 — Glass Inset & Controls** | `rgba(255,255,255,0.44)` | `blur(14px) saturate(160%)` | `1px solid rgba(255,255,255,0.72)` | `inset 0 1px 2px rgba(19, 36, 27, 0.05)` | Input, tombol kaca sekunder, chip referensi harga, dan sub-kartu statistik. |

### 2.3 Teks & Garis Struktural (Kontras Tinggi Luar Ruangan)
| Nama Deskriptif | Kode Hex / RGBA | Peran Fungsional |
| :--- | :--- | :--- |
| **Deep Forest Charcoal** | `#13241B` | Teks utama, angka KPI, judul halaman, ikon aktif (kontras `>= 10:1` di atas kaca putih). |
| **Muted Pine Slate** | `#4A6355` | Label input, metadata tanggal, subjudul, keterangan sekunder. |
| **Whisper Sage Line** | `rgba(19, 36, 27, 0.08)` | Garis pemisah internal (*hairline divider*) di dalam kartu atau tabel. |

### 2.4 Aksen Aksi & Status Semantik
| Nama Deskriptif | Fill / Surface | Ink / Foreground | Peran Fungsional |
| :--- | :--- | :--- | :--- |
| **Soft Mint Glass (Primary CTA)** | `rgba(176, 236, 200, 0.88)` → `rgba(136, 218, 172, 0.82)` | `#103220` | Tombol aksi utama *liquid glass* (*"Simpan ke Buku Kas"*, *"Masuk"*, *"Daftar Backup Gratis"*), lembut serasi namun kontras tinggi (`~9.5:1`). |
| **Pastel Lime Highlight** | `#D8F86B` | `#13241B` | Tombol aksi cepat melingkar utama (*Quick Action + Hitung/Catat*), lencana sorotan. |
| **Mint Profit (Pemasukan/Untung)** | `#DDF5E5` | `#156B3F` | Lencana tren positif (`↗ +12,4%`), pemasukan penjualan TBS, status tersinkron. |
| **Peach Amber (Biaya/Pupuk)** | `#FDECD8` | `#9A4A12` | Kategori pengeluaran kebun (pupuk, herbisida, upah, BBM), status menunggu sinkronisasi. |
| **Soft Rose (Kasbon/Minus/Error)** | `#FCE0E2` | `#B4232C` | Peringatan kasbon melebihi hasil panen, validasi error, aksi hapus akun. |
| **Mist Blue (Info/Referensi)** | `#DFECFF` | `#1E4E8C` | Chip referensi harga daerah, informasi mode lokal/offline, kategori alat & iuran. |

### 2.5 Mode Gelap (*Tropical Twilight Liquid Glass*)
Mode gelap memakai kanvas *twilight slate* netral elegan dengan aurora senja multi-pastel agar terasa modern ala *visionOS / iOS 26* (menghindari nuansa hijau-hitam gelap berlebihan):
- **Midnight Slate Canvas (`#0F131A`):** Latar dasar gelap *midnight slate* yang tenang dan serasi dengan kombinasi *aurora* dingin yang halus (*sapphire blue* `rgba(76,118,196,0.22)`, *muted indigo* `rgba(116,110,204,0.17)`, *steel blue* `rgba(74,152,186,0.14)`, dan *slate violet* `rgba(98,112,184,0.15)`) tanpa nuansa hijau ataupun merah/cokelat mencolok.
- **Frosted Slate Liquid Glass Cards:** `rgba(38,43,56,0.62)` → `rgba(24,28,38,0.50)` dengan *blur* `24px`, tepi `1px solid rgba(255,255,255,0.13)`, dan pantulan kilau atas netral.
- **Teks & Aksen:** Teks utama **Pearl Ivory (`#F2F5F8`)**, sekunder **Cool Slate (`#9AA5B5`)**, angka positif **Seafoam Mint (`#7DE0BE`)**, dan tombol utama **Soft Seafoam Mint Liquid Glass** (`#0E241D` ink) sebagai aksen identitas SAKU.
- **Preferensi Pengguna:** Mendukung 3 mode (`Terang`, `Gelap`, `Ikuti Sistem`) tersimpan di `localStorage` (`saku-theme`) dengan skrip inisialisasi bebas kedip (*zero-FOUC*) di `index.html`.

---

## 3. Typography Rules

- **Display & Headings — `Bricolage Grotesque` (Variable Optical Sizing):**
  - Karakter neo-grotesque organik dengan *ink-trap* ekspresif yang memberi identitas editorial-botani jauh dari kesan template SaaS standar.
  - *Brand & Judul Halaman (`h1`):* `clamp(1.75rem, 3.6vw, 2.5rem)`, berat `700–800`, `letter-spacing: -0.03em`, `text-wrap: balance`.
  - *Judul Kartu & Bagian (`h2`, `h3`):* `1rem–1.25rem` (`16px–20px`), berat `700`, `letter-spacing: -0.02em`.
- **Body & UI Controls — `Instrument Sans`:**
  - *Body, Input & Tombol:* Minimal `14px–16px` (`0.875rem–1rem`), berat `400–600`, `line-height: 1.5`, panjang baris maksimal `65ch` pada teks deskriptif.
- **Financial & Agronomic Numerals — `Spline Sans` (`tabular-nums`) + `Space Mono` (Struk Thermal & Micro-Label):**
  - `Spline Sans` mempertahankan lekuk angka modern yang tegas dengan angka **`0` bersih tanpa titik/garis miring** serta perataan vertikal `tabular-nums` (`tnum`) untuk seluruh nominal **Rupiah (`Rp`)**, berat timbangan (**`kg`**), persentase sortasi (**`%`**), **BJR**, dan **HPP/kg**.
  - `Space Mono` (nol bersih tanpa titik) digunakan untuk pratinjau struk thermal 58mm dan micro-label *uppercase* (`10px–11px`, `letter-spacing: 0.1em`).
- **Larangan Tipografi:** Dilarang menggunakan font generik/template (`Inter`, `Roboto`, `Plus Jakarta Sans`, `JetBrains Mono`), font serif konvensional (*Times New Roman, Georgia*), atau teks ukuran `< 12px` untuk konten yang perlu dibaca petani di kebun.

---

## 4. Component Stylings

### 4.1 Floating Liquid Glass Navigation (Signature Component — Reference 2 & 3)
- **Mobile & Android `.apk` (`< 1024px`):**
  - Bilah kapsul mengambang (*pill-shaped*, `border-radius: 9999px`) berposisi `fixed` di bagian bawah layar dengan jarak `14px` dari bawah + `env(safe-area-inset-bottom)`.
  - Menggunakan material **Tier 2 — Floating Liquid Pill** (`blur(28px)`, tepi *specular* putih mengilap).
  - Menampung maksimal **5 item** (`Kalkulator`, `Buku Kas`, `Kebun`, `Laporan`, `Pengaturan/Akun` — atau 4 item bagi peran `foreman`).
  - Item aktif ditandai dengan kapsul dalam (*inner glass/charcoal pill*) dan ikon + label `Deep Forest Charcoal` (`#13241B`), sedangkan item non-aktif menggunakan `Muted Pine Slate` (`#4A6355`) dengan stroke ikon `1.75px`.
- **Desktop & Tablet Lebar (`>= 1024px`):**
  - Bilah navigasi atas berbentuk kapsul *liquid glass* di tengah (terinspirasi *Reference 3*) berisi tautan menu utama, didampingi kapsul identitas/workspace di sisi kiri dan kapsul status sinkronisasi + akun di sisi kanan.

### 4.2 Hero KPI & Segmented Composition Card (Reference 1)
- Di bagian atas halaman utama/laporan, tampilkan kartu kaca **Tier 1** (*rounded `28px`*) dengan:
  - Baris mikro-label + badge status (`MODE LOKAL` / `TERSINKRON`).
  - Angka KPI utama berukuran besar (`tabular-nums`), misal total **Pendapatan Bersih** atau **Saldo Kebun**.
  - Pil tren/margin (`↗ +Rp ...` berwarna *Mint Profit* atau *Soft Rose* bila negatif).
  - **Segmented Horizontal Bar** (tinggi `8px`, `rounded-full`, jarak antar-segmen `3px`) memvisualisasikan komposisi pendapatan bersih vs upah panen vs langsir/angkut vs kasbon menggunakan warna pastel (*Pastel Lime*, *Mint*, *Mist Blue*, *Warm Peach*).

### 4.3 Quick Action Circles (Reference 1)
- Baris berisi **4 tombol aksi melingkar** (`52px × 52px`, `rounded-full`, target sentuh nyaman `>= 44px`) dengan label singkat di bawahnya:
  - Lingkaran aksi utama menggunakan **Pastel Lime Highlight** (`#D8F86B`) dengan ikon `#13241B`.
  - Lingkaran aksi sekunder menggunakan **Tier 1 Glass** dengan tepi putih *specular*.
  - Efek tekan taktil: `active:scale-95` dan transisi `150ms`.

### 4.4 Buttons
- **Primary Soft Mint Glass Pill:** Bentuk kapsul penuh (`rounded-full`), latar *liquid glass* hijau mint pastel (`rgba(176,236,200,0.88)` → `rgba(136,218,172,0.82)`), tepi putih *specular*, teks `#103220`, tinggi minimal `44px`. Efek tekan: `translateY(1px) scale(0.975)`.
- **Secondary Glass Pill:** Latar **Tier 3 Glass Inset**, tepi putih `1px`, teks `Deep Forest Charcoal` (`#13241B`), `rounded-full`.
- **Destructive Pill:** Latar `Soft Rose` (`#FCE0E2`), teks `Deep Crimson` (`#B4232C`), konfirmasi eksplisit sebelum aksi permanen.

### 4.5 Cards, List Tiles & Sub-Cards
- **Kartu Utama:** Sudut membulat lebar (`24px–28px` / `rounded-3xl`), padding `20px–24px` (`p-5 sm:p-6`), material **Tier 1 Glass**.
- **Horizontal Mini-Cards (Blok Kebun / Aset):** Kartu kompak (`rounded-2xl`) yang dapat digulir horizontal dengan `scroll-snap-type: x mandatory` di mobile, menampilkan badge huruf/ikon melingkar berwarna pastel, nama blok, nilai akumulasi, dan persentase kontribusi.
- **Kartu Statistik 2×2 & Garis Tipis (*Reference 1 & 3*):** Di dalam kartu kaca, gunakan `1px` `Whisper Sage Line` untuk memisahkan baris atau kisi 2×2 (*Netto*, *Harga/kg*, *BJR*, *HPP/kg*) daripada menumpuk kartu di dalam kartu secara berlebihan.

### 4.6 Inputs, Chips & Segmented Controls
- **Input Field:** Label selalu berada **di atas** input (tidak menggunakan *floating label* yang sulit dibaca). Latar **Tier 3 Glass Inset**, sudut membulat `16px` (`rounded-2xl`), tinggi minimal `46px`, satuan (`kg`, `%`, `Rp`) disematkan rapi di sisi kanan/kiri dalam kotak input. Fokus ring menggunakan `2px solid rgba(27, 94, 58, 0.35)`.
- **Segmented Pill Switcher (*Reference 1 — `1D | 1W | 1M | 1Y | All`*):** Wadah kapsul kaca lembut berisi tombol pil; tab aktif memakai latar `Deep Forest Charcoal` (`#13241B`) dengan teks putih agar kontras instan.
- **Quick-Fill Price Chips:** Pil kaca kecil (`rounded-full`, tinggi `>= 36px` dengan area klik nyaman) untuk mengisi harga referensi daerah atau riwayat RAM dalam 1 ketukan.

### 4.7 Charts, Loaders & Empty States
- **Grafik Arus Kas & Tren Harga:** Garis halus (`2px` stroke `#1B5E3A`) dengan isian gradasi pastel hijau ke transparan di bawah kurva, titik penanda aktif (*active dot*), serta ringkasan `Terendah` & `Tertinggi` di bawah grafik (*Reference 1*). Bungkus dalam kontainer `w-full` dengan tinggi responsif (`h-56 sm:h-72`).
- **Loading States:** *Skeletal shimmer* kaca lembut yang meniru bentuk kartu/angka—hindari *spinner* berputar generik untuk pemuatan halaman penuh.
- **Empty States:** Komposisi ikon botani/kebun di dalam lingkaran kaca pastel disertai ajakan aksi 1-klik (misal *"Catat Panen Pertama"*).

---

## 5. Layout & Responsive Principles

Setiap halaman **SAKU** wajib mematuhi standar *mobile-first* tanpa *horizontal overflow* (`document.documentElement.scrollWidth <= window.innerWidth`):

| Breakpoint | Lebar Layar | Pola Tata Letak |
| :--- | :--- | :--- |
| **Small Mobile & Mobile** | `320px–767px` | Tata letak 1 kolom penuh (`px-4`, `gap-4`), *padding* bawah `>= 96px` agar konten tidak tertutup *Floating Liquid Pill Bottom Nav*. Semua tombol aksi dan chip membungkus rapi (`flex-wrap gap-2`). |
| **Tablet** | `768px–1023px` | Kisi 2 kolom untuk ringkasan KPI dan daftar kebun; tabel dibungkus `w-full overflow-x-auto` agar tidak melebarkan halaman. |
| **Laptop & Desktop** | `1024px–1440px` | *Floating Top Glass Pill Nav* menggantikan *bottom nav*. Kalkulator menggunakan *2-column asymmetric split* (kiri: input form; kanan: *sticky live preview struk & breakdown*). |
| **Ultrawide** | `>= 1920px` | Kontainer dibatasi `max-w-[1360px]` terpusat di atas kanvas *aurora mesh* hijau pastel agar garis baca dan kartu tidak melar berlebihan. |

- **Aturan Wajib CSS:**
  - Gunakan `min-h-[100dvh]` (bukan `h-screen` agar aman dari *address bar* Safari/Chrome mobile).
  - Selalu sertakan `min-w-0` pada anak `flex` dan `grid` yang berisi teks panjang, nominal Rupiah besar, atau grafik.
  - Modal dan *bottom sheet* dibatasi `max-h-[90dvh] flex flex-col` dengan isi `overflow-y-auto`.

---

## 6. Motion, Performance & Print

- **Prinsip Gerak:** Halus, kenyal namun ringan (`cubic-bezier(0.22, 1, 0.36, 1)` untuk transisi UI `180ms–360ms`). Seluruh animasi **hanya** menggunakan properti ramah GPU (`transform` dan `opacity`; dilarang menganimasikan `width`, `height`, `top`, `left`).
- **Katalog Animasi Sistem:**
  - *Living Aurora Drift:* Pergeseran sangat pelan (`20s ease-in-out infinite alternate`, `translate3d` <= 2%) pada latar *aurora mesh* agar nuansa *liquid glass* terasa hidup tanpa membebani CPU.
  - *Apple Liquid Glass Menu Glide:* Lensa kaca tunggal (`.liquid-nav-lens`) meluncur elastis (`420ms cubic-bezier(0.32, 1.18, 0.45, 1)`) dari menu aktif ke menu tujuan disertai *droplet swell* (`saku-liquid-swell`), *icon spring pop* (`saku-icon-pop`), dan transisi konten terarah (`animate-route-forward` / `animate-route-backward`) pada Mobile, Tablet, dan Desktop.
  - *Route & Staggered Card Reveal:* Setiap perpindahan halaman memakai transisi halus (`280ms–320ms`), sedangkan kartu/KPI muncul berurutan (`animate-card-in` + `.stagger-1..5`, jeda `45ms`).
  - *Interactive Glass Feedback:* Kartu interaktif mengangkat lembut `-2px` saat *hover* (`.glass-card-interactive`), tombol utama memiliki kilau cahaya diagonal (`.btn-primary-pill::after`), navigasi kapsul memberi respons tekan *squish* (`scale(0.94)`), serta grafik batang meluas halus (`animate-bar-grow`).
  - *Live Pulse:* Indikator status sinkronisasi/real-time memakai titik denyut lembut (`animate-status-pulse`).
- **Aksesibilitas Gerak:** Hormati `@media (prefers-reduced-motion: reduce)` dengan menonaktifkan seluruh animasi dan transisi otomatis.
- **Performa Android RAM 2–3 GB:**
  - Batasi `backdrop-filter: blur(...)` pada kartu permukaan utama dan bilah navigasi (hindari menumpuk lebih dari 2 lapisan blur sekaligus).
  - Seluruh animasi berjalan di CSS murni (0 KB library JS tambahan).
- **Mode Cetak / Simpan PDF (`@media print`):**
  - Seluruh efek kaca, latar *aurora mesh*, dan bilah navigasi mengambang (`.no-print`) otomatis dinonaktifkan; dokumen beralih ke latar putih bersih (`#FFFFFF`) dengan teks hitam tajam (`#111827`) agar hemat tinta dan rapi sebagai laporan kebun.

---

## 7. Anti-Patterns (Dilarang Keras)

1. **Dilarang menggunakan hitam pekat (`#000000`)** untuk teks atau latar—selalu gunakan `Deep Forest Charcoal` (`#13241B`).
2. **Dilarang memakai palet neon ungu/biru AI atau *outer glow* mencolok**—pertahankan palet hijau pastel botani dan aksen pastel yang tenang.
3. **Dilarang menempatkan teks putih tipis di atas kaca hijau pastel terang**—pastikan setiap teks di atas kaca pastel memiliki rasio kontras minimal `4.5:1`.
4. **Dilarang memakai emoji sebagai ikon UI**—gunakan ikon garis tipis konsisten dari `lucide-react` (`strokeWidth={1.75}`).
5. **Dilarang memicu *horizontal scroll* halaman** di layar `320px–430px` atau membuat target sentuh `< 44px`.
6. **Dilarang menggunakan pembulatan float JS mentah pada angka yang ditampilkan**—seluruh angka Rupiah dan berat berasal dari `@sawit/shared` dan diformat dengan `tabular-nums`.
