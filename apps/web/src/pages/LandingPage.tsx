import { formatIdr, PLAN_QUOTAS } from '@sawit/shared';
import {
    ArrowRight,
    BarChart3,
    Calculator,
    Check,
    CloudOff,
    Coins,
    ShieldCheck,
    Users,
    WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { SakuLogo } from '@/components/SakuLogo';
import { useAuth } from '@/context/AuthContext';

const FEATURES = [
    {
        icon: Calculator,
        title: 'Kalkulator TBS Presisi & Struk 58mm',
        desc: 'Hitung bruto, tara, sortasi %, upah panen, langsir, hingga kasbon dengan aritmetika desimal eksak. Bagikan Nota WA atau cetak printer Bluetooth thermal 58mm.',
    },
    {
        icon: CloudOff,
        title: '100% Offline-First di Kebun',
        desc: 'Seluruh menu tetap berjalan lancar tanpa sinyal menggunakan penyimpanan lokal IndexedDB, lalu otomatis sinkron ke cloud begitu internet kembali.',
    },
    {
        icon: BarChart3,
        title: 'Buku Kas & Analisis HPP/kg',
        desc: 'Pantau pemasukan, pengeluaran pupuk/rawat, yield ton/Ha, margin per kg, serta ekspor laporan CSV kapan saja untuk semua kebun Anda.',
    },
    {
        icon: Users,
        title: 'Multi-Peran Pemilik & Mandor',
        desc: 'Undang mandor untuk mencatat panen dan pengeluaran lapangan tanpa membuka akses laporan laba bersih atau penghapusan kebun.',
    },
];

export default function LandingPage() {
    const { user } = useAuth();

    return (
        <div className="min-h-[100dvh] bg-white text-[#0B0F19] relative z-10 selection:bg-[#DCF682] selection:text-[#0B0F19]">
            {/* Hero Section — Split Editorial Layout inspired by reference */}
            <section className="w-full max-w-[1440px] mx-auto min-h-[100dvh] grid grid-cols-1 lg:grid-cols-12">
                {/* Mobile Top Navigation */}
                <header className="flex lg:hidden items-center justify-between gap-3 px-5 py-4 border-b border-black/5 bg-white sticky top-0 z-30">
                    <Link to="/" className="inline-flex items-center gap-2.5 min-w-0">
                        <SakuLogo className="h-7 w-7 shrink-0" />
                        <span className="font-display font-extrabold text-lg tracking-tight text-[#0B0F19]">
                            SAKU
                        </span>
                    </Link>
                    <Link
                        to="/calculator"
                        className="inline-flex h-10 items-center justify-center rounded-full bg-[#0B0F19] px-4 text-xs font-semibold text-white hover:bg-[#1B5E3A] transition-colors shrink-0"
                    >
                        Coba Kalkulator
                    </Link>
                </header>

                {/* Left Half: Seamless Full-Bleed 3D Hero Illustration fading into pure white */}
                <div className="relative lg:col-span-6 flex flex-col justify-between overflow-hidden min-h-[420px] sm:min-h-[540px] lg:min-h-[100dvh] bg-white">
                    {/* Desktop Top-Left Brand floating over soft mint top-left corner */}
                    <div className="hidden lg:flex items-center relative z-20 px-10 pt-9">
                        <Link to="/" className="inline-flex items-center gap-2.5 group">
                            <SakuLogo className="h-8 w-8 shrink-0 transition-transform group-hover:scale-105" />
                            <span className="font-display font-extrabold text-xl tracking-tight text-[#0B0F19]">
                                SAKU
                            </span>
                        </Link>
                    </div>

                    {/* Full-bleed 3D Hero Artwork with smooth GPU-only floating loop */}
                    <img
                        src="/images/landing-hero-3d.jpg"
                        alt="Tampilan 3D aplikasi SAKU SawitKalkulator untuk perhitungan panen TBS dan buku kas petani sawit"
                        className="animate-hero-float w-full h-full object-cover object-center lg:absolute lg:inset-0 select-none"
                    />
                    {/* Ambient studio light pulse & diagonal sheen sweep */}
                    <div
                        aria-hidden="true"
                        className="animate-hero-glow pointer-events-none absolute -top-12 right-8 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(220,246,130,0.45)_0%,rgba(16,185,129,0.18)_48%,transparent_72%)] blur-2xl z-10"
                    />
                    <div
                        aria-hidden="true"
                        className="animate-hero-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent z-10"
                    />
                    {/* Soft right-edge white feather on desktop for invisible seam */}
                    <div
                        aria-hidden="true"
                        className="hidden lg:block absolute inset-y-0 right-0 w-16 bg-gradient-to-r from-transparent to-white pointer-events-none z-10"
                    />
                </div>

                {/* Right Half: Minimal Top Nav + Bold Editorial Headline + 2-Stat Footer */}
                <div className="lg:col-span-6 bg-white flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-16 py-8 sm:py-10 lg:py-9 min-w-0">
                    {/* Desktop Top-Right Minimal Nav */}
                    <header className="hidden lg:flex items-center justify-end gap-7 text-[13px] font-medium text-[#6B7280]">
                        <a href="#fitur" className="hover:text-[#0B0F19] transition-colors">
                            Fitur
                        </a>
                        <a href="#harga" className="hover:text-[#0B0F19] transition-colors">
                            Harga
                        </a>
                        <a href="#tentang" className="hover:text-[#0B0F19] transition-colors">
                            Tentang
                        </a>
                        <Link
                            to="/calculator"
                            className="inline-flex h-10 items-center justify-center rounded-full bg-[#0B0F19] px-5 text-xs font-semibold text-white hover:bg-[#1B5E3A] transition-colors"
                        >
                            {user ? 'Buka Aplikasi' : 'Coba Kalkulator'}
                        </Link>
                    </header>

                    {/* Center Editorial Copy */}
                    <div className="my-auto py-8 lg:py-12 max-w-lg min-w-0">
                        <h1 className="font-display font-extrabold text-4xl sm:text-5xl xl:text-[56px] leading-[1.06] tracking-[-0.035em] text-[#0B0F19]">
                            Keuangan kebun
                            <br />
                            lebih mudah untuk
                            <br />
                            petani sawit
                        </h1>

                        <p className="mt-5 text-sm sm:text-base text-[#6B7280] leading-relaxed max-w-md">
                            Baik saat hitung panen TBS harian, kelola banyak kebun, atau pantau HPP/kg tanpa sinyal —{' '}
                            <span className="font-semibold text-[#0B0F19]">SAKU</span> hadir membantu pembukuan sawit Anda.
                        </p>

                        <div className="mt-7 flex flex-wrap items-center gap-3">
                            <Link
                                to="/calculator"
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#0B0F19] px-6 text-sm font-semibold text-white hover:bg-[#1B5E3A] transition-colors"
                            >
                                <span>{user ? 'Masuk ke Kalkulator' : 'Mulai Hitung Gratis'}</span>
                                <ArrowRight className="h-4 w-4" />
                            </Link>

                            {!user && (
                                <Link
                                    to="/login"
                                    className="inline-flex h-12 items-center justify-center rounded-full border border-black/15 px-5 text-sm font-semibold text-[#0B0F19] hover:bg-[#F3FAF5] transition-colors"
                                >
                                    Masuk Akun
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Bottom 2-Column Metrics Strip (exact reference footer) */}
                    <div className="pt-6 border-t border-black/5 lg:border-t-0 flex items-center gap-8 sm:gap-12">
                        <div className="min-w-0">
                            <div className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-[#E5F6EC] text-[#1B5E3A] mb-2">
                                <WifiOff className="h-3.5 w-3.5" />
                            </div>
                            <p className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[#0B0F19] tabular-nums">
                                100%
                            </p>
                            <p className="text-xs text-[#6B7280] mt-1">Offline-first di kebun</p>
                        </div>

                        <div aria-hidden="true" className="w-px h-14 bg-[#E5E7EB] shrink-0" />

                        <div className="min-w-0">
                            <div className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-[#FEF3C7] text-[#B45309] mb-2">
                                <Coins className="h-3.5 w-3.5" />
                            </div>
                            <p className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[#0B0F19] tabular-nums">
                                Rp 0
                            </p>
                            <p className="text-xs text-[#6B7280] mt-1">Gratis mulai hitung TBS</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 1: Fitur Utama */}
            <section id="fitur" className="border-t border-black/5 bg-[#F8FBF9]">
                <div className="w-full max-w-[1200px] mx-auto px-6 py-16 sm:py-20 space-y-10">
                    <div className="max-w-xl space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#1B5E3A]">Fitur Utama SAKU</p>
                        <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0F19]">
                            Dirancang khusus untuk realitas lapangan perkebunan sawit
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {FEATURES.map((item) => {
                            const Icon = item.icon;
                            return (
                                <div
                                    key={item.title}
                                    className="rounded-2xl border border-black/8 bg-white p-6 space-y-3 min-w-0"
                                >
                                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5F6EC] text-[#1B5E3A]">
                                        <Icon className="h-5 w-5" />
                                    </div>
                                    <h3 className="font-display font-bold text-base text-[#0B0F19]">{item.title}</h3>
                                    <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed">{item.desc}</p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Section 2: Paket Harga */}
            <section id="harga" className="border-t border-black/5 bg-white">
                <div className="w-full max-w-[1200px] mx-auto px-6 py-16 sm:py-20 space-y-10">
                    <div className="max-w-xl space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#1B5E3A]">Paket Transparan</p>
                        <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0F19]">
                            Mulai gratis, tingkatkan saat kebun & tim berkembang
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {Object.values(PLAN_QUOTAS).map((plan) => {
                            const isPopular = plan.tier === 'pro';
                            return (
                                <div
                                    key={plan.tier}
                                    className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 min-w-0 ${
                                        isPopular
                                            ? 'border-[#1B5E3A] bg-[#F3FAF5]'
                                            : 'border-black/8 bg-white'
                                    }`}
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="font-display font-bold text-lg text-[#0B0F19]">
                                                {plan.label}
                                            </h3>
                                            {isPopular && (
                                                <span className="rounded-full bg-[#1B5E3A] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                                    Populer
                                                </span>
                                            )}
                                        </div>
                                        <p className="font-display font-extrabold text-3xl text-[#0B0F19] tabular-nums">
                                            {plan.priceMonthlyIdr === 0
                                                ? 'Rp 0'
                                                : formatIdr(plan.priceMonthlyIdr)}
                                            {plan.priceMonthlyIdr > 0 && (
                                                <span className="text-xs font-medium text-[#6B7280]"> /bulan</span>
                                            )}
                                        </p>
                                        <ul className="space-y-2 pt-2 text-xs sm:text-sm text-[#4B5563]">
                                            <li className="flex items-center gap-2">
                                                <Check className="h-4 w-4 text-[#1B5E3A] shrink-0" />
                                                Hingga {plan.maxEstates} kebun aktif
                                            </li>
                                            <li className="flex items-center gap-2">
                                                <Check className="h-4 w-4 text-[#1B5E3A] shrink-0" />
                                                Hingga {plan.maxMembers} anggota (Pemilik/Manajer/Mandor)
                                            </li>
                                            <li className="flex items-center gap-2">
                                                <Check className="h-4 w-4 text-[#1B5E3A] shrink-0" />
                                                Offline-first, Nota WA, Struk 58mm & Laporan HPP
                                            </li>
                                        </ul>
                                    </div>

                                    <Link
                                        to={plan.tier === 'free' ? '/calculator' : '/register'}
                                        className={`inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition-colors ${
                                            isPopular
                                                ? 'bg-[#0B0F19] text-white hover:bg-[#1B5E3A]'
                                                : 'border border-black/15 text-[#0B0F19] hover:bg-[#F3FAF5]'
                                        }`}
                                    >
                                        {plan.tier === 'free' ? 'Coba Sekarang' : 'Pilih Paket'}
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Section 3: Tentang & Keamanan UU PDP + Footer */}
            <footer id="tentang" className="border-t border-black/5 bg-[#F8FBF9]">
                <div className="w-full max-w-[1200px] mx-auto px-6 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div className="space-y-2 max-w-lg min-w-0">
                        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#1B5E3A]">
                            <ShieldCheck className="h-4 w-4" />
                            Privasi Terjaga · Selaras UU PDP No. 27/2022
                        </div>
                        <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed">
                            SAKU (Sawit, Analisis, Kas, Untung) membantu petani sawit mandiri dan pengelola RAM mencatat
                            panen secara transparan, akurat, dan aman antar perangkat Web, PWA, serta Android.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#4B5563]">
                        <Link to="/calculator" className="hover:text-[#0B0F19]">
                            Kalkulator
                        </Link>
                        <Link to="/login" className="hover:text-[#0B0F19]">
                            Masuk
                        </Link>
                        <Link to="/privacy-policy" className="hover:text-[#0B0F19]">
                            Kebijakan Privasi
                        </Link>
                        <Link to="/terms" className="hover:text-[#0B0F19]">
                            Ketentuan Layanan
                        </Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}
