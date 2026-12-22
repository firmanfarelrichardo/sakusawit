import { formatDateId, formatIdr, formatKg, formatNumberId, todayIsoDate } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Plus, Printer, Trash2, TrendingUp } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { localDb } from '@/db/localDb';
import {
    buildLocalCsv,
    computeLocalFinancialReport,
    createPriceReferenceLocal,
    deletePriceReferenceLocal,
} from '@/db/localRepo';

const EXPENSE_BAR_COLORS = ['bg-[#4bb87d]', 'bg-[#e69262]', 'bg-[#6ea0e8]', 'bg-[#86d6a4]', 'bg-[#d9b64c]'];

export default function ReportsPage() {
    const { showFlash } = useAuth();
    const today = todayIsoDate();
    const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
    const [to, setTo] = useState(`${today.slice(0, 4)}-12-31`);
    const [estateUuid, setEstateUuid] = useState('');
    const [showPriceForm, setShowPriceForm] = useState(false);

    const [province, setProvince] = useState('Riau');
    const [buyerName, setBuyerName] = useState('');
    const [priceStr, setPriceStr] = useState('');
    const [effectiveDate, setEffectiveDate] = useState(today);

    const estates = useLiveQuery(() => localDb.estates.filter((e) => !e.deletedAt).sortBy('name'), []) ?? [];
    const categories = useLiveQuery(() => localDb.categories.filter((c) => !c.deletedAt).toArray(), []) ?? [];
    const harvests = useLiveQuery(() => localDb.harvests.filter((h) => !h.deletedAt).toArray(), []) ?? [];
    const transactions = useLiveQuery(() => localDb.transactions.filter((t) => !t.deletedAt).toArray(), []) ?? [];
    const priceRefs =
        useLiveQuery(
            () =>
                localDb.priceReferences
                    .filter((p) => !p.deletedAt)
                    .reverse()
                    .sortBy('effectiveDate'),
            [],
        ) ?? [];

    const categoryMap = useMemo(
        () => new Map(categories.map((c) => [c.slug, { name: c.name, groupName: c.groupName }])),
        [categories],
    );
    const estateMap = useMemo(() => new Map(estates.map((e) => [e.clientUuid, e.name])), [estates]);

    const report = useMemo(
        () =>
            computeLocalFinancialReport({
                from,
                to,
                estateUuid: estateUuid || null,
                estates,
                harvests,
                transactions,
                categoryMap,
            }),
        [from, to, estateUuid, estates, harvests, transactions, categoryMap],
    );

    const maxMonthlyAmount = Math.max(
        1,
        ...report.monthlySeries.map((m) => Math.max(m.incomeIdr, m.expenseIdr)),
    );

    const priceRange = useMemo(() => {
        if (priceRefs.length === 0) return null;
        const vals = priceRefs.map((p) => p.pricePerKg);
        return { min: Math.min(...vals), max: Math.max(...vals) };
    }, [priceRefs]);

    const handleDownloadCsv = () => {
        const filtered = transactions
            .filter(
                (t) =>
                    !t.deletedAt &&
                    t.transactionDate >= from &&
                    t.transactionDate <= to &&
                    (!estateUuid || t.estateUuid === estateUuid),
            )
            .sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));
        const csv = buildLocalCsv(filtered, categoryMap, estateMap);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `laporan-kas-sawit-${from}-sd-${to}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleAddPrice = async (e: FormEvent) => {
        e.preventDefault();
        const pricePerKg = Number.parseInt(priceStr.replace(/[^\d]/g, ''), 10);
        if (!Number.isFinite(pricePerKg) || pricePerKg <= 0) return;

        await createPriceReferenceLocal({
            province,
            buyerName,
            pricePerKg,
            effectiveDate,
        });
        setBuyerName('');
        setPriceStr('');
        setShowPriceForm(false);
        showFlash('success', 'Catatan harga RAM disimpan.');
    };

    return (
        <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Laporan & Analisis HPP Sawit
                        </h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Periode {formatDateId(from)} – {formatDateId(to)}
                        </p>
                    </div>

                    <div className="no-print flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={handleDownloadCsv}
                            className="btn-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold cursor-pointer"
                        >
                            <Download className="h-4 w-4 text-palm" strokeWidth={1.85} />
                            Unduh CSV (Excel)
                        </button>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold cursor-pointer"
                        >
                            <Printer className="h-4 w-4" strokeWidth={1.85} />
                            Cetak / PDF
                        </button>
                    </div>
                </div>

                {/* Filters */}
                <div className="no-print glass-card rounded-[24px] p-4 flex flex-wrap items-end gap-3">
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Dari</label>
                        <input
                            type="date"
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                            className="glass-input w-full h-11 rounded-2xl px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Sampai</label>
                        <input
                            type="date"
                            value={to}
                            onChange={(e) => setTo(e.target.value)}
                            className="glass-input w-full h-11 rounded-2xl px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[150px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Kebun</label>
                        <select
                            value={estateUuid}
                            onChange={(e) => setEstateUuid(e.target.value)}
                            className="glass-input w-full h-11 rounded-2xl px-3 text-sm"
                        >
                            <option value="">Semua Kebun</option>
                            {estates.map((est) => (
                                <option key={est.clientUuid} value={est.clientUuid}>
                                    {est.name}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* KPI Grid (Liquid Glass Metric Cards) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="animate-card-in stagger-1 glass-card-interactive glass-card rounded-[26px] p-5 bg-gradient-to-br from-palm-soft/45 via-white/25 to-lime-soft/40 dark:from-palm-soft/70 dark:via-transparent dark:to-lime-soft/40 min-w-0">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">Laba / Rugi Bersih</p>
                        <p
                            className={`mt-2 text-2xl font-extrabold font-num break-words ${
                                report.netProfitIdr < 0 ? 'text-danger' : 'text-palm'
                            }`}
                        >
                            {formatIdr(report.netProfitIdr)}
                        </p>
                        <p className="mt-1.5 text-xs text-ink-muted font-num">
                            Masuk {formatIdr(report.totalIncomeIdr)} · Keluar {formatIdr(report.totalExpenseIdr)}
                        </p>
                    </div>

                    <div className="animate-card-in stagger-2 glass-card-interactive glass-card rounded-[26px] p-5 bg-gradient-to-br from-amber-soft/40 via-white/30 to-white/20 dark:from-amber-soft/55 dark:via-transparent dark:to-transparent min-w-0">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                            HPP Sawit (Titik Impas)
                        </p>
                        <p className="mt-2 text-2xl font-extrabold font-num text-amber-earth break-words">
                            {report.hppPerKg !== null ? `${formatIdr(report.hppPerKg)}/kg` : '-'}
                        </p>
                        <p className="mt-1.5 text-xs text-ink-muted">Harga minimum TBS agar biaya tertutupi</p>
                    </div>

                    <div className="animate-card-in stagger-3 glass-card-interactive glass-card rounded-[26px] p-5 bg-gradient-to-br from-sky-soft/40 via-white/30 to-white/20 dark:from-sky-soft/55 dark:via-transparent dark:to-transparent min-w-0">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                            Harga Rata-rata & Margin
                        </p>
                        <p className="mt-2 text-2xl font-extrabold font-num text-ink break-words">
                            {report.averagePricePerKg !== null ? `${formatIdr(report.averagePricePerKg)}/kg` : '-'}
                        </p>
                        <p className="mt-1.5 text-xs font-bold font-num text-palm">
                            {report.marginPerKg !== null
                                ? `Margin bersih: ${formatIdr(report.marginPerKg)}/kg`
                                : 'Belum ada panen'}
                        </p>
                    </div>

                    <div className="animate-card-in stagger-4 glass-card-interactive glass-card rounded-[26px] p-5 min-w-0">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                            Total Panen & Produktivitas
                        </p>
                        <p className="mt-2 text-2xl font-extrabold font-num text-ink break-words">
                            {formatKg(report.totalNetWeightKg)}
                        </p>
                        <p className="mt-1.5 text-xs text-ink-muted font-num">
                            {report.harvestCount}x panen
                            {report.yieldTonPerHectare !== null
                                ? ` · ${formatNumberId(report.yieldTonPerHectare)} Ton/Ha`
                                : ''}
                        </p>
                    </div>
                </div>

                {/* Cashflow Bars + Expense Composition */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <section className="lg:col-span-7 min-w-0 glass-card rounded-[28px] p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Pemasukan vs Pengeluaran Bulanan</h2>
                            <div className="flex items-center gap-3 text-xs font-bold">
                                <span className="inline-flex items-center gap-1.5 text-palm">
                                    <span className="h-2.5 w-2.5 rounded-full bg-palm" /> Pemasukan
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-danger">
                                    <span className="h-2.5 w-2.5 rounded-full bg-[#e38676]" /> Pengeluaran
                                </span>
                            </div>
                        </div>

                        {report.monthlySeries.length === 0 ? (
                            <p className="py-10 text-center text-sm text-ink-muted">Belum ada data arus kas.</p>
                        ) : (
                            <div className="space-y-4">
                                {report.monthlySeries.map((m) => (
                                    <div key={m.month} className="glass-inset rounded-2xl p-3.5 space-y-2">
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="font-bold text-ink">{m.label}</span>
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 font-bold font-num ${
                                                    m.netIdr < 0
                                                        ? 'bg-danger-soft text-danger'
                                                        : 'bg-palm-soft text-palm'
                                                }`}
                                            >
                                                Bersih: {formatIdr(m.netIdr)}
                                            </span>
                                        </div>
                                        <div className="space-y-1.5">
                                            <div className="h-2.5 w-full rounded-full bg-white/75 dark:bg-white/10 overflow-hidden">
                                                <div
                                                    className="animate-bar-grow h-full rounded-full bg-gradient-to-r from-[#2e9960] to-[#7ee2a8] transition-all duration-500 ease-out"
                                                    style={{
                                                        width: `${Math.max(Math.round((m.incomeIdr / maxMonthlyAmount) * 100), m.incomeIdr > 0 ? 4 : 0)}%`,
                                                    }}
                                                />
                                            </div>
                                            <div className="h-2.5 w-full rounded-full bg-white/75 dark:bg-white/10 overflow-hidden">
                                                <div
                                                    className="animate-bar-grow h-full rounded-full bg-gradient-to-r from-[#dc6e5e] to-[#f4b4a2] transition-all duration-500 ease-out"
                                                    style={{
                                                        width: `${Math.max(Math.round((m.expenseIdr / maxMonthlyAmount) * 100), m.expenseIdr > 0 ? 4 : 0)}%`,
                                                    }}
                                                />
                                            </div>
                                        </div>
                                        <div className="flex justify-between text-[11px] text-ink-muted font-num">
                                            <span>Masuk: {formatIdr(m.incomeIdr)}</span>
                                            <span>Keluar: {formatIdr(m.expenseIdr)}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    <section className="lg:col-span-5 min-w-0 glass-card rounded-[28px] p-5 sm:p-6 space-y-4">
                        <h2 className="text-base font-bold text-ink">Komposisi Pengeluaran Kebun</h2>
                        {report.expenseByCategory.length === 0 ? (
                            <p className="py-10 text-center text-sm text-ink-muted">Belum ada pengeluaran.</p>
                        ) : (
                            <div className="space-y-3.5">
                                {report.expenseByCategory.map((cat, idx) => (
                                    <div key={cat.categorySlug} className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="font-semibold text-ink truncate">{cat.categoryName}</span>
                                            <span className="font-bold font-num text-ink shrink-0">
                                                {formatIdr(cat.amountIdr)} ({cat.sharePercent}%)
                                            </span>
                                        </div>
                                        <div className="h-2.5 w-full rounded-full bg-white/75 dark:bg-white/10 overflow-hidden">
                                            <div
                                                className={`animate-bar-grow h-full rounded-full transition-all duration-500 ease-out ${EXPENSE_BAR_COLORS[idx % EXPENSE_BAR_COLORS.length]}`}
                                                style={{ width: `${Math.min(100, Math.max(cat.sharePercent, 3))}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                {/* Estate Table */}
                {report.estateBreakdown.length > 0 && (
                    <section className="glass-card rounded-[28px] overflow-hidden">
                        <div className="px-5 py-4 border-b border-line">
                            <h2 className="text-base font-bold text-ink">Performa per Kebun / Blok</h2>
                        </div>
                        <div className="w-full overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-line bg-white/45 dark:bg-white/5 text-[11px] uppercase tracking-wider text-ink-muted">
                                    <tr>
                                        <th className="px-5 py-3.5 font-bold">Kebun</th>
                                        <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Luas</th>
                                        <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Panen Netto</th>
                                        <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">HPP / kg</th>
                                        <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Laba Bersih</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {report.estateBreakdown.map((row) => (
                                        <tr key={row.clientUuid} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                                            <td className="px-5 py-3.5 font-bold text-ink">{row.name}</td>
                                            <td className="px-5 py-3.5 text-right font-num whitespace-nowrap">
                                                {formatNumberId(row.areaHectares)} Ha
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-num whitespace-nowrap">
                                                {formatKg(row.netWeightKg)}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-num whitespace-nowrap text-amber-earth font-semibold">
                                                {row.hppPerKg !== null ? formatIdr(row.hppPerKg) : '-'}
                                            </td>
                                            <td
                                                className={`px-5 py-3.5 text-right font-bold font-num whitespace-nowrap ${
                                                    row.netProfitIdr < 0 ? 'text-danger' : 'text-palm'
                                                }`}
                                            >
                                                {formatIdr(row.netProfitIdr)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {/* Price References */}
                <section className="glass-card rounded-[28px] p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-lime-accent text-[#13241b] shrink-0">
                                <TrendingUp className="h-4 w-4" strokeWidth={2} />
                            </span>
                            <div>
                                <h2 className="text-base font-bold text-ink">Riwayat & Catatan Harga TBS</h2>
                                {priceRange && (
                                    <p className="text-xs text-ink-muted font-num">
                                        Rentang tercatat: Terendah {formatIdr(priceRange.min)} · Tertinggi{' '}
                                        {formatIdr(priceRange.max)}
                                    </p>
                                )}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowPriceForm((v) => !v)}
                            className="no-print btn-lime-accent inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
                        >
                            <Plus className="h-4 w-4" strokeWidth={2} />
                            Catat Harga RAM
                        </button>
                    </div>

                    {showPriceForm && (
                        <form
                            onSubmit={(e) => void handleAddPrice(e)}
                            className="animate-pop-in no-print glass-inset rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                        >
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Provinsi</label>
                                <input
                                    type="text"
                                    required
                                    value={province}
                                    onChange={(e) => setProvince(e.target.value)}
                                    className="glass-input w-full h-10 rounded-xl px-3 text-sm"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Nama RAM / PKS</label>
                                <input
                                    type="text"
                                    required
                                    value={buyerName}
                                    onChange={(e) => setBuyerName(e.target.value)}
                                    placeholder="RAM Berkah"
                                    className="glass-input w-full h-10 rounded-xl px-3 text-sm"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Harga (Rp/kg)</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    required
                                    value={priceStr}
                                    onChange={(e) => setPriceStr(e.target.value.replace(/[^\d]/g, ''))}
                                    placeholder="3050"
                                    className="glass-input w-full h-10 rounded-xl px-3 text-sm font-bold font-num"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Tanggal</label>
                                <input
                                    type="date"
                                    required
                                    value={effectiveDate}
                                    onChange={(e) => setEffectiveDate(e.target.value)}
                                    className="glass-input w-full h-10 rounded-xl px-3 text-sm"
                                />
                            </div>
                            <button
                                type="submit"
                                className="btn-primary-pill h-10 rounded-full px-4 text-xs font-bold cursor-pointer"
                            >
                                Simpan Harga
                            </button>
                        </form>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {priceRefs.slice(0, 12).map((ref) => (
                            <div
                                key={ref.clientUuid}
                                className="glass-card-interactive glass-inset rounded-2xl p-4 flex items-start justify-between gap-2 min-w-0"
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-ink truncate">{ref.buyerName || ref.province}</p>
                                    <p className="text-[11px] text-ink-muted truncate">
                                        {ref.province} · {formatDateId(ref.effectiveDate)}
                                    </p>
                                    <p className="mt-1.5 text-base font-extrabold font-num text-palm">
                                        {formatIdr(ref.pricePerKg)}/kg
                                    </p>
                                </div>
                                {!ref.isPublic && (
                                    <button
                                        type="button"
                                        onClick={() => void deletePriceReferenceLocal(ref.clientUuid)}
                                        className="no-print inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                                        aria-label="Hapus catatan harga"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.85} />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            </div>
    );
}
