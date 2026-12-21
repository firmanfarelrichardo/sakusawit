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
import AppShell from '@/layouts/AppShell';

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
        <AppShell>
            <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Laporan & Analisis HPP Sawit
                        </h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Periode {formatDateId(from)} – {formatDateId(to)} (dihitung instan secara lokal & offline-ready)
                        </p>
                    </div>

                    <div className="no-print flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={handleDownloadCsv}
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink hover:bg-surface-muted cursor-pointer"
                        >
                            <Download className="h-4 w-4 text-palm" />
                            Unduh CSV (Excel)
                        </button>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover cursor-pointer"
                        >
                            <Printer className="h-4 w-4" />
                            Cetak / PDF
                        </button>
                    </div>
                </div>

                {/* Filters */}
                <div className="no-print rounded-2xl border border-line bg-surface p-4 flex flex-wrap items-end gap-3">
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Dari</label>
                        <input
                            type="date"
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Sampai</label>
                        <input
                            type="date"
                            value={to}
                            onChange={(e) => setTo(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[150px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Kebun</label>
                        <select
                            value={estateUuid}
                            onChange={(e) => setEstateUuid(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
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

                {/* KPI Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Laba / Rugi Bersih</p>
                        <p className={`mt-1.5 text-2xl font-extrabold tabular-nums break-words ${report.netProfitIdr < 0 ? 'text-danger' : 'text-palm'}`}>
                            {formatIdr(report.netProfitIdr)}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted tabular-nums">
                            Masuk {formatIdr(report.totalIncomeIdr)} • Keluar {formatIdr(report.totalExpenseIdr)}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">HPP Sawit (Titik Impas / kg)</p>
                        <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-earth break-words">
                            {report.hppPerKg !== null ? `${formatIdr(report.hppPerKg)}/kg` : '-'}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">Harga minimum TBS agar biaya tertutupi</p>
                    </div>

                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Harga Rata-rata & Margin</p>
                        <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-ink break-words">
                            {report.averagePricePerKg !== null ? `${formatIdr(report.averagePricePerKg)}/kg` : '-'}
                        </p>
                        <p className="mt-1 text-xs font-semibold tabular-nums text-palm">
                            {report.marginPerKg !== null ? `Margin bersih: ${formatIdr(report.marginPerKg)}/kg` : 'Belum ada panen'}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Total Panen & Produktivitas</p>
                        <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-ink break-words">
                            {formatKg(report.totalNetWeightKg)}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted tabular-nums">
                            {report.harvestCount}x panen
                            {report.yieldTonPerHectare !== null ? ` • ${formatNumberId(report.yieldTonPerHectare)} Ton/Ha` : ''}
                        </p>
                    </div>
                </div>

                {/* Cashflow Bars + Expense Composition */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <section className="lg:col-span-7 min-w-0 rounded-2xl border border-line bg-surface p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Pemasukan vs Pengeluaran Bulanan</h2>
                            <div className="flex items-center gap-3 text-xs font-semibold">
                                <span className="inline-flex items-center gap-1.5 text-palm">
                                    <span className="h-2.5 w-2.5 rounded-sm bg-palm" /> Pemasukan
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-danger">
                                    <span className="h-2.5 w-2.5 rounded-sm bg-danger/80" /> Pengeluaran
                                </span>
                            </div>
                        </div>

                        {report.monthlySeries.length === 0 ? (
                            <p className="py-10 text-center text-sm text-ink-muted">Belum ada data arus kas.</p>
                        ) : (
                            <div className="space-y-3">
                                {report.monthlySeries.map((m) => (
                                    <div key={m.month} className="space-y-1.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="font-bold text-ink">{m.label}</span>
                                            <span className={`font-bold tabular-nums ${m.netIdr < 0 ? 'text-danger' : 'text-palm'}`}>
                                                Bersih: {formatIdr(m.netIdr)}
                                            </span>
                                        </div>
                                        <div className="space-y-1">
                                            <div className="h-3 w-full rounded-full bg-surface-muted overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-palm"
                                                    style={{ width: `${Math.max(Math.round((m.incomeIdr / maxMonthlyAmount) * 100), m.incomeIdr > 0 ? 3 : 0)}%` }}
                                                />
                                            </div>
                                            <div className="h-3 w-full rounded-full bg-surface-muted overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-danger/80"
                                                    style={{ width: `${Math.max(Math.round((m.expenseIdr / maxMonthlyAmount) * 100), m.expenseIdr > 0 ? 3 : 0)}%` }}
                                                />
                                            </div>
                                        </div>
                                        <div className="flex justify-between text-[11px] text-ink-muted tabular-nums">
                                            <span>Masuk: {formatIdr(m.incomeIdr)}</span>
                                            <span>Keluar: {formatIdr(m.expenseIdr)}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    <section className="lg:col-span-5 min-w-0 rounded-2xl border border-line bg-surface p-5 space-y-4">
                        <h2 className="text-base font-bold text-ink">Komposisi Pengeluaran Kebun</h2>
                        {report.expenseByCategory.length === 0 ? (
                            <p className="py-10 text-center text-sm text-ink-muted">Belum ada pengeluaran.</p>
                        ) : (
                            <div className="space-y-3.5">
                                {report.expenseByCategory.map((cat) => (
                                    <div key={cat.categorySlug} className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="font-semibold text-ink truncate">{cat.categoryName}</span>
                                            <span className="font-bold tabular-nums text-ink shrink-0">
                                                {formatIdr(cat.amountIdr)} ({cat.sharePercent}%)
                                            </span>
                                        </div>
                                        <div className="h-2.5 w-full rounded-full bg-surface-muted overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-amber-earth"
                                                style={{ width: `${Math.min(100, Math.max(cat.sharePercent, 2))}%` }}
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
                    <section className="rounded-2xl border border-line bg-surface overflow-hidden">
                        <div className="px-5 py-4 border-b border-line">
                            <h2 className="text-base font-bold text-ink">Performa per Kebun / Blok</h2>
                        </div>
                        <div className="w-full overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-line bg-surface-muted/70 text-xs uppercase tracking-wider text-ink-muted">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">Kebun</th>
                                        <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Luas</th>
                                        <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Panen Netto</th>
                                        <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">HPP / kg</th>
                                        <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Laba Bersih</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {report.estateBreakdown.map((row) => (
                                        <tr key={row.clientUuid}>
                                            <td className="px-4 py-3 font-bold text-ink">{row.name}</td>
                                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                                                {formatNumberId(row.areaHectares)} Ha
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                                                {formatKg(row.netWeightKg)}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-amber-earth font-semibold">
                                                {row.hppPerKg !== null ? formatIdr(row.hppPerKg) : '-'}
                                            </td>
                                            <td className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${row.netProfitIdr < 0 ? 'text-danger' : 'text-palm'}`}>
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
                <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <TrendingUp className="h-5 w-5 text-palm shrink-0" />
                            <h2 className="text-base font-bold text-ink">Riwayat & Catatan Harga TBS</h2>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowPriceForm((v) => !v)}
                            className="no-print inline-flex h-10 items-center gap-1.5 rounded-xl border border-palm/30 bg-palm-soft px-3.5 text-xs font-bold text-palm hover:bg-palm hover:text-white cursor-pointer"
                        >
                            <Plus className="h-4 w-4" />
                            Catat Harga RAM
                        </button>
                    </div>

                    {showPriceForm && (
                        <form
                            onSubmit={(e) => void handleAddPrice(e)}
                            className="no-print rounded-xl border border-line bg-canvas p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                        >
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Provinsi</label>
                                <input
                                    type="text"
                                    required
                                    value={province}
                                    onChange={(e) => setProvince(e.target.value)}
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm"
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
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm"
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
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm font-bold tabular-nums"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Tanggal</label>
                                <input
                                    type="date"
                                    required
                                    value={effectiveDate}
                                    onChange={(e) => setEffectiveDate(e.target.value)}
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm"
                                />
                            </div>
                            <button
                                type="submit"
                                className="h-10 rounded-lg bg-palm px-4 text-xs font-bold text-white hover:bg-palm-hover cursor-pointer"
                            >
                                Simpan Harga
                            </button>
                        </form>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {priceRefs.slice(0, 12).map((ref) => (
                            <div
                                key={ref.clientUuid}
                                className="rounded-xl border border-line bg-canvas/60 p-3.5 flex items-start justify-between gap-2 min-w-0"
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-ink truncate">{ref.buyerName || ref.province}</p>
                                    <p className="text-[11px] text-ink-muted truncate">
                                        {ref.province} • {formatDateId(ref.effectiveDate)}
                                    </p>
                                    <p className="mt-1 text-base font-extrabold tabular-nums text-palm">
                                        {formatIdr(ref.pricePerKg)}/kg
                                    </p>
                                </div>
                                {!ref.isPublic && (
                                    <button
                                        type="button"
                                        onClick={() => void deletePriceReferenceLocal(ref.clientUuid)}
                                        className="no-print inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </AppShell>
    );
}
