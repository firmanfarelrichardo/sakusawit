import { calculateTbsHarvest, formatIdr, formatKg, PLAN_QUOTAS } from '@sawit/shared';
import {
    ArrowRight,
    BarChart3,
    Calculator,
    Check,
    Cloud,
    CloudOff,
    Coins,
    Lock,
    Printer,
    RefreshCw,
    ShieldCheck,
    Sprout,
    Users,
    WifiOff,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SakuLogo } from '@/components/SakuLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/context/AuthContext';

type ShowcaseTab = 'calc' | 'hpp' | 'offline';
type RolePreview = 'owner' | 'manager' | 'foreman';

const SHOWCASE_ITEMS: {
    id: ShowcaseTab;
    num: string;
    title: string;
    desc: string;
    icon: typeof Calculator;
}[] = [
    {
        id: 'calc',
        num: '01',
        title: 'Kalkulator TBS Presisi',
        desc: 'Hitung bruto, tara, sortasi %, upah dodos/egrek, ongkos langsir, hingga potongan kasbon dengan aritmetika desimal eksak tanpa selisih pembulatan.',
        icon: Calculator,
    },
    {
        id: 'hpp',
        num: '02',
        title: 'Buku Kas & Analisis HPP/kg',
        desc: 'Pisahkan arus kas kebun dari pengeluaran harian, pantau titik impas HPP per kg, margin bersih, serta ekspor laporan Excel (CSV) dan PDF.',
        icon: BarChart3,
    },
    {
        id: 'offline',
        num: '03',
        title: 'Offline-First & Nota Lapangan',
        desc: 'Tetap lancar di area blank spot kebun dengan penyimpanan lokal IndexedDB, kirim Nota WA 1-klik atau cetak struk Bluetooth thermal 58mm.',
        icon: CloudOff,
    },
];

const MONTHLY_DEMO = [
    { month: 'Okt', income: 14_200_000, expense: 4_800_000, hpp: 1_040, price: 2_890, heightPct: 58 },
    { month: 'Nov', income: 16_850_000, expense: 5_400_000, hpp: 1_010, price: 2_980, heightPct: 68 },
    { month: 'Des', income: 15_400_000, expense: 6_100_000, hpp: 1_160, price: 3_020, heightPct: 62 },
    { month: 'Jan', income: 19_600_000, expense: 5_200_000, hpp: 960, price: 3_120, heightPct: 82 },
    { month: 'Feb', income: 22_950_000, expense: 5_850_000, hpp: 910, price: 3_180, heightPct: 96 },
    { month: 'Mar', income: 18_700_000, expense: 4_950_000, hpp: 940, price: 3_090, heightPct: 76 },
];

const ROLE_INFO: Record<
    RolePreview,
    {
        label: string;
        tagline: string;
        can: string[];
        locked: string[];
    }
> = {
    owner: {
        label: 'Pemilik Kebun',
        tagline: 'Kendali penuh lintas kebun, tim, dan arsip keuangan.',
        can: ['Input panen & transaksi kas', 'Laporan Laba/Rugi & HPP/kg', 'Kelola kebun, tim & backup cloud'],
        locked: [],
    },
    manager: {
        label: 'Manajer Kebun',
        tagline: 'Operasional harian & pantau produktivitas setiap blok.',
        can: ['Input panen & seluruh transaksi kas', 'Kelola data kebun & harga RAM', 'Pantau laporan arus kas & HPP/kg'],
        locked: ['Hapus akun & pengaturan billing'],
    },
    foreman: {
        label: 'Mandor Lapangan',
        tagline: 'Fokus timbang buah & catat biaya di lapangan secara offline.',
        can: ['Hitung panen TBS & kirim Nota WA', 'Catat pengeluaran operasional kebun', 'Sinkronisasi otomatis saat ada sinyal'],
        locked: ['Laporan Laba/Rugi total pemilik', 'Penghapusan data kebun'],
    },
};

export default function LandingPage() {
    const { user } = useAuth();

    // Interactive Section 2 states
    const [activeTab, setActiveTab] = useState<ShowcaseTab>('calc');
    const [demoBruto, setDemoBruto] = useState(2400);
    const [demoPrice, setDemoPrice] = useState(3080);
    const [demoSortasi, setDemoSortasi] = useState(3);
    const [activeMonthIdx, setActiveMonthIdx] = useState(4);
    const [demoOnline, setDemoOnline] = useState(false);

    // Interactive Bento Role selector
    const [activeRole, setActiveRole] = useState<RolePreview>('foreman');

    const demoHarvest = useMemo(
        () =>
            calculateTbsHarvest({
                grossWeightKg: demoBruto,
                tareWeightKg: 0,
                sortationPercent: demoSortasi,
                pricePerKg: demoPrice,
                bunchCount: Math.round(demoBruto / 16),
                laborMode: 'per_kg',
                laborRate: 200,
                langsirMode: 'per_kg',
                langsirRate: 50,
                transportMode: 'per_kg',
                transportRate: 100,
                otherDeductionIdr: 0,
            }),
        [demoBruto, demoPrice, demoSortasi],
    );

    const selectedMonth = MONTHLY_DEMO[activeMonthIdx];
    const selectedRole = ROLE_INFO[activeRole];

    return (
        <div className="min-h-[100dvh] bg-white dark:bg-[#0F131A] text-[#0B0F19] dark:text-[#F2F5F8] relative z-10 selection:bg-[#DCF682] selection:text-[#0B0F19] transition-colors overflow-x-clip">
            {/* ==============================================================
                SECTION 1: HERO (Preserved)
               ============================================================== */}
            <section className="w-full max-w-[1440px] mx-auto min-h-[100dvh] grid grid-cols-1 lg:grid-cols-12">
                {/* Mobile Top Navigation */}
                <header className="flex lg:hidden items-center justify-between gap-3 px-5 py-4 border-b border-black/5 dark:border-white/10 bg-white/95 dark:bg-[#0F131A]/90 backdrop-blur sticky top-0 z-30">
                    <Link to="/" className="inline-flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2FAF5]/95 border border-white/90 shadow-sm shrink-0 p-1">
                            <SakuLogo className="h-6 w-6" />
                        </span>
                        <span className="font-display font-extrabold text-lg tracking-tight text-[#0B0F19] dark:text-[#F2F5F8]">
                            SAKU
                        </span>
                    </Link>
                    <div className="flex items-center gap-2 shrink-0">
                        <ThemeToggle />
                        <Link
                            to="/calculator"
                            className="btn-primary-pill inline-flex h-10 items-center justify-center rounded-full px-4 text-xs font-bold shrink-0"
                        >
                            Coba Kalkulator
                        </Link>
                    </div>
                </header>

                {/* Left Half: Seamless Full-Bleed 3D Hero Illustration */}
                <div className="relative lg:col-span-6 flex flex-col justify-between overflow-hidden min-h-[420px] sm:min-h-[540px] lg:min-h-[100dvh] bg-white dark:bg-[#0F131A]">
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
                        className="animate-hero-float w-full h-full object-cover object-center lg:absolute lg:inset-0 select-none dark:brightness-[0.82] dark:contrast-[1.06] dark:saturate-[0.95]"
                    />
                    <div
                        aria-hidden="true"
                        className="hidden dark:block pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#0F131A]/45 via-transparent to-[#0F131A]/55 z-10"
                    />
                    <div
                        aria-hidden="true"
                        className="animate-hero-glow pointer-events-none absolute -top-12 right-8 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(220,246,130,0.45)_0%,rgba(16,185,129,0.18)_48%,transparent_72%)] blur-2xl z-10"
                    />
                    <div
                        aria-hidden="true"
                        className="animate-hero-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 dark:via-white/10 to-transparent z-10"
                    />
                    <div
                        aria-hidden="true"
                        className="hidden lg:block absolute inset-y-0 right-0 w-24 dark:w-44 bg-gradient-to-r from-transparent via-transparent dark:via-[#0F131A]/70 to-white dark:to-[#0F131A] pointer-events-none z-10"
                    />
                    <div
                        aria-hidden="true"
                        className="lg:hidden absolute inset-x-0 bottom-0 h-16 dark:h-24 bg-gradient-to-b from-transparent to-white dark:to-[#0F131A] pointer-events-none z-10"
                    />
                </div>

                {/* Right Half: Minimal Top Nav + Bold Editorial Headline + 2-Stat Footer */}
                <div className="lg:col-span-6 bg-white dark:bg-[#0F131A] flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-16 py-8 sm:py-10 lg:py-9 min-w-0">
                    {/* Desktop Top-Right Minimal Nav */}
                    <header className="hidden lg:flex items-center justify-end gap-6 text-[13px] font-medium text-[#6B7280] dark:text-[#9AA5B5]">
                        <a href="#fitur" className="hover:text-[#0B0F19] dark:hover:text-[#F2F5F8] transition-colors">
                            Fitur
                        </a>
                        <a href="#ekosistem" className="hover:text-[#0B0F19] dark:hover:text-[#F2F5F8] transition-colors">
                            Ekosistem
                        </a>
                        <a href="#harga" className="hover:text-[#0B0F19] dark:hover:text-[#F2F5F8] transition-colors">
                            Harga
                        </a>
                        <ThemeToggle />
                        <Link
                            to="/calculator"
                            className="btn-primary-pill inline-flex h-10 items-center justify-center rounded-full px-5 text-xs font-bold"
                        >
                            {user ? 'Buka Aplikasi' : 'Coba Kalkulator'}
                        </Link>
                    </header>

                    {/* Center Editorial Copy */}
                    <div className="my-auto py-8 lg:py-12 max-w-lg min-w-0">
                        <h1 className="font-display font-extrabold text-4xl sm:text-5xl xl:text-[56px] leading-[1.06] tracking-[-0.035em] text-[#0B0F19] dark:text-[#F2F5F8]">
                            Keuangan kebun
                            <br />
                            lebih mudah untuk
                            <br />
                            petani sawit
                        </h1>

                        <p className="mt-5 text-sm sm:text-base text-[#6B7280] dark:text-[#9AA5B5] leading-relaxed max-w-md">
                            Baik saat hitung panen TBS harian, kelola banyak kebun, atau pantau HPP/kg tanpa sinyal —{' '}
                            <span className="font-semibold text-[#0B0F19] dark:text-[#F2F5F8]">SAKU</span> hadir membantu pembukuan sawit Anda.
                        </p>

                        <div className="mt-7 flex flex-wrap items-center gap-3">
                            <Link
                                to="/calculator"
                                className="btn-primary-pill inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold"
                            >
                                <span>{user ? 'Masuk ke Kalkulator' : 'Mulai Hitung Gratis'}</span>
                                <ArrowRight className="h-4 w-4" />
                            </Link>

                            {!user && (
                                <Link
                                    to="/login"
                                    className="btn-glass-pill inline-flex h-12 items-center justify-center rounded-full px-5 text-sm font-bold"
                                >
                                    Masuk Akun
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Bottom 2-Column Metrics Strip */}
                    <div className="pt-6 border-t border-black/5 dark:border-white/10 lg:border-t-0 flex items-center gap-8 sm:gap-12">
                        <div className="min-w-0">
                            <div className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-palm-soft text-palm mb-2">
                                <WifiOff className="h-3.5 w-3.5" />
                            </div>
                            <p className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[#0B0F19] dark:text-[#F2F5F8] tabular-nums">
                                100%
                            </p>
                            <p className="text-xs text-[#6B7280] dark:text-[#9AA5B5] mt-1">Offline-first di kebun</p>
                        </div>

                        <div aria-hidden="true" className="w-px h-14 bg-[#E5E7EB] dark:bg-white/12 shrink-0" />

                        <div className="min-w-0">
                            <div className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-amber-soft text-amber-earth mb-2">
                                <Coins className="h-3.5 w-3.5" />
                            </div>
                            <p className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-[#0B0F19] dark:text-[#F2F5F8] tabular-nums">
                                Rp 0
                            </p>
                            <p className="text-xs text-[#6B7280] dark:text-[#9AA5B5] mt-1">Gratis mulai hitung TBS</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* ==============================================================
                SECTION 2: INTERACTIVE SPLIT FEATURE SHOWCASE
               ============================================================== */}
            <section
                id="fitur"
                className="relative border-t border-black/5 dark:border-white/10 bg-[#F4FAF6] dark:bg-[#131822]"
            >
                <div className="w-full max-w-[1240px] mx-auto px-5 sm:px-8 py-20 sm:py-24 space-y-10">
                    {/* Editorial 2-Column Intro */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
                        <div className="lg:col-span-6 min-w-0">
                            <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-ink leading-[1.12]">
                                Coba langsung cara kerja <span className="text-palm">SAKU</span> di kebun
                            </h2>
                        </div>
                        <p className="lg:col-span-6 text-sm sm:text-base text-ink-muted leading-relaxed lg:max-w-lg lg:justify-self-end">
                            Pilih salah satu alur di bawah dan geser angkanya — rasakan langsung bagaimana perhitungan panen TBS, pemantauan HPP/kg, dan sinkronisasi offline bekerja dalam satu layar.
                        </p>
                    </div>

                    {/* Interactive Split Showcase Container */}
                    <div className="glass-card rounded-[32px] p-4 sm:p-6 lg:p-7 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
                        {/* Left: 01 / 02 / 03 Clickable Switcher */}
                        <div className="lg:col-span-5 flex flex-col justify-between gap-2.5 min-w-0">
                            {SHOWCASE_ITEMS.map((item) => {
                                const Icon = item.icon;
                                const isSelected = activeTab === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setActiveTab(item.id)}
                                        className={`w-full text-left rounded-[22px] p-5 border transition-all duration-300 cursor-pointer ${
                                            isSelected
                                                ? 'bg-gradient-to-br from-[#DEF6E8] via-[#EFFAF3] to-[#F3FBD8] text-ink border-[#AEE2C3] shadow-[0_14px_30px_-14px_rgba(38,122,76,0.22)] dark:from-[#232D3E] dark:via-[#1C2332] dark:to-[#1F2938] dark:border-palm/35 dark:text-ink dark:shadow-[0_16px_36px_-14px_rgba(4,6,12,0.55)]'
                                                : 'bg-transparent border-transparent text-ink hover:bg-white/60 dark:hover:bg-white/5'
                                        }`}
                                    >
                                        <div className="flex items-start gap-3.5">
                                            <span
                                                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl shrink-0 transition-colors ${
                                                    isSelected
                                                        ? 'bg-white/85 text-palm shadow-xs dark:bg-palm/20 dark:text-palm'
                                                        : 'bg-palm-soft/75 text-palm'
                                                }`}
                                            >
                                                <Icon className="h-4 w-4" strokeWidth={2} />
                                            </span>
                                            <div className="min-w-0 space-y-1.5">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={`font-mono text-[11px] font-bold ${
                                                            isSelected ? 'text-palm' : 'text-ink-muted'
                                                        }`}
                                                    >
                                                        {item.num}
                                                    </span>
                                                    <h3 className="font-display font-bold text-base leading-snug text-ink">
                                                        {item.title}
                                                    </h3>
                                                </div>
                                                <p className="text-xs sm:text-[13px] leading-relaxed text-ink-muted">
                                                    {item.desc}
                                                </p>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Right: Pastel Aurora Interactive Stage */}
                        <div className="lg:col-span-7 relative rounded-[26px] p-5 sm:p-7 flex flex-col justify-center overflow-hidden min-w-0 bg-[radial-gradient(ellipse_at_12%_14%,rgba(196,216,254,0.62),transparent_58%),radial-gradient(ellipse_at_88%_16%,rgba(232,246,184,0.65),transparent_58%),radial-gradient(ellipse_at_86%_86%,rgba(252,216,230,0.58),transparent_60%),linear-gradient(145deg,#e9f7ee,#eef5fb)] dark:bg-[radial-gradient(ellipse_at_12%_14%,rgba(76,118,196,0.26),transparent_58%),radial-gradient(ellipse_at_88%_16%,rgba(116,110,204,0.22),transparent_58%),radial-gradient(ellipse_at_86%_86%,rgba(74,152,186,0.2),transparent_60%),linear-gradient(145deg,#151A25,#18202D)] border border-white/80 dark:border-white/12">
                            {/* TAB 01: LIVE INTERACTIVE TBS MINI CALCULATOR */}
                            {activeTab === 'calc' && (
                                <div
                                    key="stage-calc"
                                    className="animate-pop-in glass-card-strong rounded-[24px] p-5 sm:p-6 space-y-5"
                                >
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-ink-muted">Estimasi Hasil Bersih</p>
                                        <p className="mt-1 text-3xl sm:text-4xl font-extrabold font-num tracking-tight text-ink break-words">
                                            {formatIdr(demoHarvest.netRevenueIdr)}
                                        </p>
                                    </div>

                                    {/* Interactive Bruto Weight Slider */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-xs font-semibold">
                                            <span className="text-ink-muted">Geser Berat Kotor (Bruto)</span>
                                            <span className="font-num font-bold text-ink">{formatKg(demoBruto)}</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={500}
                                            max={5000}
                                            step={100}
                                            value={demoBruto}
                                            onChange={(e) => setDemoBruto(Number(e.target.value))}
                                            aria-label="Simulasi berat kotor TBS"
                                            className="w-full accent-[#1B5E3A] dark:accent-[#7DE0BE] cursor-pointer h-2 rounded-full"
                                        />
                                    </div>

                                    {/* Interactive Price & Sortation Chips */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <p className="text-[11px] font-semibold text-ink-muted">Harga TBS / kg</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {[2850, 3080, 3250].map((p) => (
                                                    <button
                                                        key={p}
                                                        type="button"
                                                        onClick={() => setDemoPrice(p)}
                                                        className={`h-8 rounded-full px-3 text-xs font-bold font-num transition-all cursor-pointer ${
                                                            demoPrice === p
                                                                ? 'btn-primary-pill'
                                                                : 'glass-chip text-ink'
                                                        }`}
                                                    >
                                                        {formatIdr(p)}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="space-y-1.5">
                                            <p className="text-[11px] font-semibold text-ink-muted">Sortasi / Refaksi</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {[0, 3, 5].map((s) => (
                                                    <button
                                                        key={s}
                                                        type="button"
                                                        onClick={() => setDemoSortasi(s)}
                                                        className={`h-8 rounded-full px-3 text-xs font-bold font-num transition-all cursor-pointer ${
                                                            demoSortasi === s
                                                                ? 'btn-primary-pill'
                                                                : 'glass-chip text-ink'
                                                        }`}
                                                    >
                                                        {s}%
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Live Breakdown Strip */}
                                    <div className="glass-inset rounded-2xl p-3.5 grid grid-cols-3 gap-2 text-xs">
                                        <div className="min-w-0">
                                            <p className="text-ink-muted truncate">Kotor TBS</p>
                                            <p className="font-num font-bold text-ink mt-0.5 truncate">
                                                {formatIdr(demoHarvest.grossRevenueIdr)}
                                            </p>
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-ink-muted truncate">Biaya Panen</p>
                                            <p className="font-num font-bold text-danger mt-0.5 truncate">
                                                -{formatIdr(demoHarvest.harvestCostTotalIdr)}
                                            </p>
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-ink-muted truncate">Efektif / kg</p>
                                            <p className="font-num font-bold text-palm mt-0.5 truncate">
                                                {formatIdr(demoHarvest.effectivePricePerKg)}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex justify-end pt-1">
                                        <Link
                                            to="/calculator"
                                            className="btn-primary-pill inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-xs font-bold shrink-0"
                                        >
                                            Buka Kalkulator Penuh
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    </div>
                                </div>
                            )}

                            {/* TAB 02: INTERACTIVE REVENUE & HPP BAR CHART */}
                            {activeTab === 'hpp' && (
                                <div
                                    key="stage-hpp"
                                    className="animate-pop-in glass-card-strong rounded-[24px] p-5 sm:p-6 space-y-5"
                                >
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-ink-muted">
                                            Laba Bersih · {selectedMonth.month}
                                        </p>
                                        <p className="mt-1 text-3xl sm:text-4xl font-extrabold font-num tracking-tight text-ink">
                                            {formatIdr(selectedMonth.income - selectedMonth.expense)}
                                        </p>
                                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-num">
                                            <span className="font-bold text-palm">
                                                Margin +{formatIdr(selectedMonth.price - selectedMonth.hpp)}/kg
                                            </span>
                                            <span className="text-ink-muted">
                                                HPP {formatIdr(selectedMonth.hpp)}/kg
                                            </span>
                                        </div>
                                    </div>

                                    {/* Interactive 6-Month Bar Chart */}
                                    <div className="pt-2">
                                        <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-44">
                                            {MONTHLY_DEMO.map((m, idx) => {
                                                const active = idx === activeMonthIdx;
                                                return (
                                                    <button
                                                        key={m.month}
                                                        type="button"
                                                        onClick={() => setActiveMonthIdx(idx)}
                                                        className="group flex flex-col items-center justify-end gap-2 h-full cursor-pointer"
                                                    >
                                                        <div className="w-full flex-1 flex items-end justify-center">
                                                            <div
                                                                className={`w-full max-w-[44px] rounded-2xl transition-all duration-300 relative flex items-start justify-center pt-2 ${
                                                                    active
                                                                        ? 'bg-gradient-to-b from-[#2E9E63] to-[#7BE2A8] dark:from-[#7DE0BE] dark:to-[#3A9A78] shadow-[0_10px_22px_-6px_rgba(46,158,99,0.45)] scale-[1.03]'
                                                                        : 'bg-palm-soft/90 dark:bg-white/10 group-hover:bg-palm/30 dark:group-hover:bg-white/20'
                                                                }`}
                                                                style={{ height: `${m.heightPct}%` }}
                                                            >
                                                                {active && (
                                                                    <span className="text-[9px] font-bold font-num text-white dark:text-[#0E241D]">
                                                                        {Math.round(((m.income - m.expense) / m.income) * 100)}%
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <span
                                                            className={`text-xs font-bold transition-colors ${
                                                                active ? 'text-ink' : 'text-ink-muted'
                                                            }`}
                                                        >
                                                            {m.month}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div className="glass-inset rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-num">
                                        <span className="text-ink-muted">
                                            Masuk: <strong className="text-palm">{formatIdr(selectedMonth.income)}</strong>
                                        </span>
                                        <span className="text-ink-muted">
                                            Keluar: <strong className="text-danger">{formatIdr(selectedMonth.expense)}</strong>
                                        </span>
                                    </div>
                                </div>
                            )}

                            {/* TAB 03: INTERACTIVE OFFLINE-FIRST & RECEIPT SIMULATOR */}
                            {activeTab === 'offline' && (
                                <div
                                    key="stage-offline"
                                    className="animate-pop-in glass-card-strong rounded-[24px] p-5 sm:p-6 space-y-5"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5">
                                            <span
                                                className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${
                                                    demoOnline
                                                        ? 'bg-palm-soft text-palm'
                                                        : 'bg-amber-soft text-amber-earth'
                                                }`}
                                            >
                                                {demoOnline ? (
                                                    <Cloud className="h-5 w-5" />
                                                ) : (
                                                    <CloudOff className="h-5 w-5" />
                                                )}
                                            </span>
                                            <div>
                                                <p className="text-sm font-bold text-ink">
                                                    {demoOnline ? 'Sinyal Kembali · Tersinkron' : 'Mode Blank Spot Kebun'}
                                                </p>
                                                <p className="text-xs text-ink-muted">
                                                    {demoOnline
                                                        ? 'Delta sync mendorong antrean lokal ke cloud otomatis.'
                                                        : 'Catatan tersimpan aman di IndexedDB perangkat.'}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setDemoOnline((v) => !v)}
                                            className="btn-glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold cursor-pointer"
                                        >
                                            <RefreshCw className="h-3.5 w-3.5" />
                                            {demoOnline ? 'Uji Offline' : 'Simulasi Online'}
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="glass-inset rounded-2xl p-4 space-y-2">
                                            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                                                Antrean Sinkronisasi
                                            </p>
                                            <div className="space-y-1.5 text-xs">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-semibold text-ink">Panen Blok Utara</span>
                                                    <span
                                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                            demoOnline
                                                                ? 'bg-palm-soft text-palm'
                                                                : 'bg-amber-soft text-amber-earth'
                                                        }`}
                                                    >
                                                        {demoOnline ? 'Cloud OK' : 'Lokal'}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-semibold text-ink">Pupuk NPK 4 Zak</span>
                                                    <span
                                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                            demoOnline
                                                                ? 'bg-palm-soft text-palm'
                                                                : 'bg-amber-soft text-amber-earth'
                                                        }`}
                                                    >
                                                        {demoOnline ? 'Cloud OK' : 'Lokal'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="glass-inset rounded-2xl p-4 space-y-1.5 font-mono text-[11px] text-ink">
                                            <div className="flex items-center justify-between text-ink-muted pb-1 border-b border-line">
                                                <span>STRUK 58MM</span>
                                                <Printer className="h-3.5 w-3.5 text-palm" />
                                            </div>
                                            <p className="flex justify-between">
                                                <span>Netto</span>
                                                <span className="font-bold">2.328 kg</span>
                                            </p>
                                            <p className="flex justify-between">
                                                <span>Harga</span>
                                                <span className="font-bold">Rp 3.080</span>
                                            </p>
                                            <p className="flex justify-between text-palm font-bold pt-1 border-t border-line">
                                                <span>BERSIH</span>
                                                <span>Rp 6.355.440</span>
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* ==============================================================
                SECTION 3: ASYMMETRIC BENTO ECOSYSTEM
               ============================================================== */}
            <section id="ekosistem" className="border-t border-black/5 dark:border-white/10 bg-white dark:bg-[#0F131A]">
                <div className="w-full max-w-[1240px] mx-auto px-5 sm:px-8 py-20 sm:py-24 space-y-12">
                    <div className="text-center max-w-2xl mx-auto space-y-3">
                        <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-ink leading-tight">
                            Dari kebun swadaya hingga koordinasi tim lapangan
                        </h2>
                        <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
                            Seluruh blok kebun, peran mandor, dan catatan hasil panen menyatu dalam antarmuka yang tetap ringan di Android lapangan.
                        </p>
                    </div>

                    {/* 12-Col Asymmetric Bento Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Bento 1 (5 cols): Multi-Estate Productivity Card */}
                        <div className="lg:col-span-5 glass-card glass-card-interactive rounded-[30px] p-6 flex flex-col justify-between gap-6 min-w-0">
                            <div className="space-y-2">
                                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-palm-soft text-palm">
                                    <Sprout className="h-5 w-5" strokeWidth={1.9} />
                                </span>
                                <h3 className="font-display font-bold text-xl text-ink">
                                    Pantau Multi-Kebun & Yield
                                </h3>
                                <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                                    Bandingkan produktivitas Ton/Ha dan biaya pupuk antar blok kebun secara otomatis per periode panen.
                                </p>
                            </div>

                            {/* Visual Mini Sparkline & Block Chips */}
                            <div className="glass-inset rounded-2xl p-4 space-y-3">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-ink">Tren Produktivitas Blok</span>
                                    <span className="font-num font-bold text-palm">1,84 Ton/Ha</span>
                                </div>
                                <svg
                                    viewBox="0 0 280 76"
                                    className="w-full h-18 overflow-visible"
                                    aria-hidden="true"
                                >
                                    <defs>
                                        <linearGradient id="saku-bento-area" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#34D399" stopOpacity="0.35" />
                                            <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
                                        </linearGradient>
                                    </defs>
                                    <path
                                        d="M4 58 C 46 52, 62 32, 102 36 C 142 40, 168 18, 206 22 C 236 25, 254 10, 276 8 L 276 74 L 4 74 Z"
                                        fill="url(#saku-bento-area)"
                                    />
                                    <path
                                        d="M4 58 C 46 52, 62 32, 102 36 C 142 40, 168 18, 206 22 C 236 25, 254 10, 276 8"
                                        fill="none"
                                        stroke="#1B5E3A"
                                        className="dark:stroke-[#7DE0BE]"
                                        strokeWidth="2.5"
                                        strokeLinecap="round"
                                    />
                                    <circle cx="206" cy="22" r="4.5" className="fill-[#1B5E3A] dark:fill-[#7DE0BE]" />
                                    <circle cx="276" cy="8" r="4.5" className="fill-[#D8F86B] stroke-[#16221C]" strokeWidth="1.5" />
                                </svg>
                                <div className="flex flex-wrap gap-2 text-[11px] font-num">
                                    <span className="glass-chip rounded-full px-2.5 py-1 font-bold text-ink">
                                        Blok Utara · 4,5 Ha
                                    </span>
                                    <span className="glass-chip rounded-full px-2.5 py-1 font-bold text-ink">
                                        Blok Selatan · 3,0 Ha
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Bento 2 (7 cols): Soft Mist-Periwinkle & Mint Liquid Glass Role Collaboration Card */}
                        <div className="lg:col-span-7 relative rounded-[30px] p-6 sm:p-7 overflow-hidden bg-[radial-gradient(ellipse_at_88%_12%,rgba(196,218,254,0.7),transparent_58%),radial-gradient(ellipse_at_12%_88%,rgba(186,238,210,0.62),transparent_58%),linear-gradient(145deg,#eef6fc,#f2faf5)] dark:bg-[radial-gradient(ellipse_at_88%_12%,rgba(76,118,196,0.24),transparent_58%),radial-gradient(ellipse_at_12%_88%,rgba(74,152,186,0.2),transparent_58%),linear-gradient(145deg,#151A25,#18202D)] text-ink border border-white/90 dark:border-white/12 shadow-[0_18px_42px_-16px_rgba(24,52,72,0.12)] dark:shadow-[0_20px_48px_-16px_rgba(4,6,12,0.5)] flex flex-col justify-between gap-6 min-w-0">
                            <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                                <div className="space-y-2 max-w-md min-w-0">
                                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-soft text-sky-ink">
                                        <Users className="h-5 w-5" strokeWidth={1.9} />
                                    </span>
                                    <h3 className="font-display font-bold text-xl text-ink">
                                        Kolaborasi Tim & Hak Akses Terjaga
                                    </h3>
                                    <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                                        Ketuk peran di bawah untuk melihat batasan akses otomatis antar Pemilik, Manajer, dan Mandor.
                                    </p>
                                </div>

                                {/* Interactive Role Pills */}
                                <div className="glass-inset inline-flex flex-wrap gap-1 rounded-full p-1">
                                    {(
                                        [
                                            { id: 'owner', label: 'Pemilik' },
                                            { id: 'manager', label: 'Manajer' },
                                            { id: 'foreman', label: 'Mandor' },
                                        ] as { id: RolePreview; label: string }[]
                                    ).map((r) => (
                                        <button
                                            key={r.id}
                                            type="button"
                                            onClick={() => setActiveRole(r.id)}
                                            className={`h-9 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
                                                activeRole === r.id
                                                    ? 'btn-lime-accent'
                                                    : 'text-ink-muted hover:text-ink hover:bg-white/50 dark:hover:bg-white/10'
                                            }`}
                                        >
                                            {r.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Live Role Permission Card */}
                            <div
                                key={activeRole}
                                className="animate-pop-in relative z-10 glass-card-strong rounded-2xl p-4 sm:p-5 space-y-3"
                            >
                                <div>
                                    <p className="font-display font-bold text-base text-ink">{selectedRole.label}</p>
                                    <p className="text-xs text-ink-muted">{selectedRole.tagline}</p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                                    <ul className="space-y-2">
                                        {selectedRole.can.map((perm) => (
                                            <li key={perm} className="flex items-start gap-2 text-ink">
                                                <Check className="h-4 w-4 text-palm shrink-0 mt-0.5" />
                                                <span>{perm}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    {selectedRole.locked.length > 0 && (
                                        <ul className="space-y-2">
                                            {selectedRole.locked.map((perm) => (
                                                <li key={perm} className="flex items-start gap-2 text-ink-muted">
                                                    <Lock className="h-3.5 w-3.5 text-danger shrink-0 mt-0.5" />
                                                    <span>Terkunci: {perm}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Bento 3 (12 cols): Wide Pastel Aurora Banner Card */}
                        <div className="lg:col-span-12 relative rounded-[32px] p-6 sm:p-8 lg:p-10 overflow-hidden border border-white/85 dark:border-white/12 bg-[radial-gradient(ellipse_at_12%_20%,rgba(232,246,184,0.75),transparent_55%),radial-gradient(ellipse_at_88%_30%,rgba(252,216,230,0.68),transparent_56%),radial-gradient(ellipse_at_55%_90%,rgba(196,216,254,0.62),transparent_60%),linear-gradient(135deg,#eef9f1,#f9f3ef)] dark:bg-[radial-gradient(ellipse_at_12%_20%,rgba(76,118,196,0.24),transparent_55%),radial-gradient(ellipse_at_88%_30%,rgba(116,110,204,0.22),transparent_56%),radial-gradient(ellipse_at_55%_90%,rgba(74,152,186,0.22),transparent_60%),linear-gradient(135deg,#151A25,#1A202D)] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                            <div className="lg:col-span-6 space-y-4 min-w-0">
                                <h3 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-ink leading-tight">
                                    Dari 1 kebun keluarga hingga manajemen RAM & Koperasi
                                </h3>
                                <p className="text-sm text-ink-muted leading-relaxed max-w-lg">
                                    Mulai gratis langsung dari browser atau Android tanpa registrasi berbelit. Semua catatan lokal siap di-backup ke cloud kapan saja Anda butuh.
                                </p>
                                <div className="pt-1 flex flex-wrap gap-3">
                                    <Link
                                        to="/calculator"
                                        className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-bold"
                                    >
                                        <span>Buka Kalkulator Sekarang</span>
                                        <ArrowRight className="h-4 w-4" />
                                    </Link>
                                    <Link
                                        to="/register"
                                        className="btn-glass-pill inline-flex h-11 items-center rounded-full px-5 text-sm font-bold"
                                    >
                                        Daftar Backup Gratis
                                    </Link>
                                </div>
                            </div>

                            {/* Floating Stacked Segmented Progress Strips */}
                            <div className="lg:col-span-6 space-y-3.5 min-w-0">
                                <div className="glass-card-strong glass-card-interactive rounded-2xl p-4 sm:p-5 space-y-2.5 lg:-rotate-1">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                        <span className="font-bold text-ink">Rotasi Panen · Kebun Utama</span>
                                        <span className="font-num font-extrabold text-palm">Rp 18.420.000</span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-1 h-4">
                                        {Array.from({ length: 12 }).map((_, i) => (
                                            <span
                                                key={`top-${i}`}
                                                className={`rounded-sm ${
                                                    i < 9
                                                        ? 'bg-[#48BA7C] dark:bg-[#7DE0BE]'
                                                        : 'bg-palm-soft dark:bg-white/12'
                                                }`}
                                            />
                                        ))}
                                    </div>
                                    <div className="flex justify-between text-[11px] text-ink-muted font-num">
                                        <span>Netto 6.240 kg</span>
                                        <span>Margin +Rp 2.080/kg</span>
                                    </div>
                                </div>

                                <div className="glass-card-strong glass-card-interactive rounded-2xl p-4 sm:p-5 space-y-2.5 lg:translate-x-4 lg:rotate-1">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                        <span className="font-bold text-ink">Rekap Timbang · RAM Mitra</span>
                                        <span className="font-num font-extrabold text-sky-ink">Rp 42.910.000</span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-1 h-4">
                                        {Array.from({ length: 12 }).map((_, i) => (
                                            <span
                                                key={`bot-${i}`}
                                                className={`rounded-sm ${
                                                    i < 10
                                                        ? 'bg-[#6B9BF2] dark:bg-[#8FB5FA]'
                                                        : 'bg-sky-soft dark:bg-white/12'
                                                }`}
                                            />
                                        ))}
                                    </div>
                                    <div className="flex justify-between text-[11px] text-ink-muted font-num">
                                        <span>14 Nota Timbang</span>
                                        <span>Struk 58mm & WA Siap</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ==============================================================
                SECTION 4: PAKET HARGA
               ============================================================== */}
            <section id="harga" className="border-t border-black/5 dark:border-white/10 bg-[#F4FAF6] dark:bg-[#131822]">
                <div className="w-full max-w-[1240px] mx-auto px-5 sm:px-8 py-20 sm:py-24 space-y-10">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                        <div className="max-w-xl">
                            <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-ink">
                                Mulai gratis, naik kelas saat kebun berkembang
                            </h2>
                        </div>
                        <p className="text-sm text-ink-muted max-w-sm">
                            Kalkulator TBS dan Buku Kas lokal selalu gratis dipakai kapan saja tanpa kartu kredit.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {Object.values(PLAN_QUOTAS).map((plan) => {
                            const isPopular = plan.tier === 'pro';
                            return (
                                <div
                                    key={plan.tier}
                                    className={`glass-card glass-card-interactive rounded-[28px] p-6 sm:p-7 flex flex-col justify-between gap-6 min-w-0 ${
                                        isPopular
                                            ? 'ring-1 ring-palm/40 bg-gradient-to-br from-palm-soft/55 via-white/40 to-lime-soft/45 dark:from-white/[0.06] dark:via-transparent dark:to-white/[0.02]'
                                            : ''
                                    }`}
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="font-display font-bold text-lg text-ink">
                                                {plan.label}
                                            </h3>
                                            {isPopular && (
                                                <span className="rounded-full bg-palm-soft border border-palm/20 px-3 py-0.5 text-[11px] font-bold text-palm">
                                                    Populer
                                                </span>
                                            )}
                                        </div>
                                        <p className="font-num font-extrabold text-3xl text-ink">
                                            {plan.priceMonthlyIdr === 0
                                                ? 'Rp 0'
                                                : formatIdr(plan.priceMonthlyIdr)}
                                            {plan.priceMonthlyIdr > 0 && (
                                                <span className="font-sans text-xs font-medium text-ink-muted">
                                                    {' '}
                                                    /bulan
                                                </span>
                                            )}
                                        </p>
                                        <ul className="space-y-2.5 pt-2 text-xs sm:text-sm text-ink-muted">
                                            <li className="flex items-center gap-2">
                                                <Check className="h-4 w-4 text-palm shrink-0" />
                                                Hingga {plan.maxEstates} kebun aktif
                                            </li>
                                            <li className="flex items-center gap-2">
                                                <Check className="h-4 w-4 text-palm shrink-0" />
                                                Hingga {plan.maxMembers} anggota (Pemilik/Manajer/Mandor)
                                            </li>
                                            <li className="flex items-center gap-2">
                                                <Check className="h-4 w-4 text-palm shrink-0" />
                                                Nota WA, Struk 58mm & Laporan HPP
                                            </li>
                                        </ul>
                                    </div>

                                    <Link
                                        to={plan.tier === 'free' ? '/calculator' : '/register'}
                                        className={`inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-bold ${
                                            isPopular ? 'btn-primary-pill' : 'btn-glass-pill'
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

            {/* ==============================================================
                SECTION 5: EDITORIAL FOOTER
               ============================================================== */}
            <footer id="tentang" className="border-t border-black/5 dark:border-white/10 bg-white dark:bg-[#0F131A]">
                <div className="w-full max-w-[1240px] mx-auto px-5 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
                    <div className="md:col-span-5 space-y-3 min-w-0">
                        <Link to="/" className="inline-flex items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2FAF5]/95 border border-white/90 shadow-sm shrink-0 p-1">
                                <SakuLogo className="h-6 w-6" />
                            </span>
                            <span className="font-display font-extrabold text-lg tracking-tight text-ink">SAKU</span>
                        </Link>
                        <p className="text-xs sm:text-sm text-ink-muted leading-relaxed max-w-md">
                            SAKU (Sawit, Analisis, Kas, Untung) membantu petani sawit mandiri dan pengelola RAM mencatat panen secara presisi, transparan, dan tetap berjalan tanpa sinyal.
                        </p>
                        <div className="inline-flex items-center gap-2 text-xs font-bold text-palm pt-1">
                            <ShieldCheck className="h-4 w-4" />
                            Privasi Terjaga · Selaras UU PDP No. 27/2022
                        </div>
                    </div>

                    <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6 text-xs sm:text-sm">
                        <div className="space-y-2.5">
                            <p className="font-display font-bold text-ink">Produk</p>
                            <ul className="space-y-2 text-ink-muted">
                                <li>
                                    <Link to="/calculator" className="hover:text-ink transition-colors">
                                        Kalkulator TBS
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/transactions" className="hover:text-ink transition-colors">
                                        Buku Kas Kebun
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/estates" className="hover:text-ink transition-colors">
                                        Multi-Kebun
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/reports" className="hover:text-ink transition-colors">
                                        Laporan HPP
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <p className="font-display font-bold text-ink">Akses</p>
                            <ul className="space-y-2 text-ink-muted">
                                <li>
                                    <Link to="/login" className="hover:text-ink transition-colors">
                                        Masuk Akun
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/register" className="hover:text-ink transition-colors">
                                        Daftar Backup Gratis
                                    </Link>
                                </li>
                                <li>
                                    <a href="#fitur" className="hover:text-ink transition-colors">
                                        Simulasi Fitur
                                    </a>
                                </li>
                                <li>
                                    <a href="#harga" className="hover:text-ink transition-colors">
                                        Paket Harga
                                    </a>
                                </li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <p className="font-display font-bold text-ink">Kepatuhan</p>
                            <ul className="space-y-2 text-ink-muted">
                                <li>
                                    <Link to="/privacy-policy" className="hover:text-ink transition-colors">
                                        Kebijakan Privasi
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/terms" className="hover:text-ink transition-colors">
                                        Ketentuan Layanan
                                    </Link>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}
