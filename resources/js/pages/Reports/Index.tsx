import { Head, router, useForm } from '@inertiajs/react';
import { Download, Filter, Plus, Printer, Trash2, TrendingUp } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import AppShell from '@/layouts/AppShell';
import { formatDateId, formatIdr, formatKg, formatNumberId } from '@/lib/format';
import type { Estate, FinancialReport, TbsPriceReference } from '@/types/sawit';

interface ReportsPageProps {
    report: FinancialReport;
    estates: Estate[];
    priceReferences: TbsPriceReference[];
}

export default function ReportsIndex({ report, estates, priceReferences }: ReportsPageProps) {
    const [from, setFrom] = useState(report.from);
    const [to, setTo] = useState(report.to);
    const [estateId, setEstateId] = useState(report.estate_id ? String(report.estate_id) : '');
    const [showPriceForm, setShowPriceForm] = useState(false);

    const priceForm = useForm({
        province: 'Riau',
        regency: '',
        buyer_name: '',
        price_per_kg: '',
        effective_date: new Date().toISOString().slice(0, 10),
        notes: '',
    });

    const applyFilters = (e: FormEvent) => {
        e.preventDefault();
        router.get(
            '/reports',
            {
                from,
                to,
                estate_id: estateId || undefined,
            },
            { preserveState: true },
        );
    };

    const submitPriceLog = (e: FormEvent) => {
        e.preventDefault();
        priceForm.post('/price-references', {
            preserveScroll: true,
            onSuccess: () => {
                priceForm.reset('buyer_name', 'price_per_kg', 'notes');
                setShowPriceForm(false);
            },
        });
    };

    const csvUrl = `/reports/export.csv?from=${encodeURIComponent(report.from)}&to=${encodeURIComponent(report.to)}${
        report.estate_id ? `&estate_id=${report.estate_id}` : ''
    }`;

    const maxMonthlyAmount = Math.max(
        1,
        ...report.monthly_series.map((m) => Math.max(m.income_idr, m.expense_idr)),
    );

    return (
        <AppShell>
            <Head title="Laporan Laba Rugi & HPP Sawit" />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Laporan & Analisis HPP Sawit
                        </h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Periode {formatDateId(report.from)} – {formatDateId(report.to)}
                        </p>
                    </div>

                    <div className="no-print flex flex-wrap gap-2">
                        <a
                            href={csvUrl}
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink hover:bg-surface-muted transition-colors"
                        >
                            <Download className="h-4 w-4 text-palm" />
                            Unduh CSV (Excel)
                        </a>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover transition-colors cursor-pointer"
                        >
                            <Printer className="h-4 w-4" />
                            Cetak / PDF
                        </button>
                    </div>
                </div>

                {/* Filter Bar */}
                <form
                    onSubmit={applyFilters}
                    className="no-print rounded-2xl border border-line bg-surface p-4 flex flex-wrap items-end gap-3"
                >
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label htmlFor="r_from" className="block text-xs font-semibold text-ink-muted">
                            Dari Tanggal
                        </label>
                        <input
                            id="r_from"
                            type="date"
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label htmlFor="r_to" className="block text-xs font-semibold text-ink-muted">
                            Sampai Tanggal
                        </label>
                        <input
                            id="r_to"
                            type="date"
                            value={to}
                            onChange={(e) => setTo(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[150px] flex-1">
                        <label htmlFor="r_estate" className="block text-xs font-semibold text-ink-muted">
                            Kebun
                        </label>
                        <select
                            id="r_estate"
                            value={estateId}
                            onChange={(e) => setEstateId(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        >
                            <option value="">Semua Kebun</option>
                            {estates.map((est) => (
                                <option key={est.id} value={est.id}>
                                    {est.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <button
                        type="submit"
                        className="h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-muted px-4 text-sm font-bold text-ink hover:bg-line/50 cursor-pointer"
                    >
                        <Filter className="h-4 w-4" />
                        Tampilkan
                    </button>
                </form>

                {/* Primary Profit & HPP KPI Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Laba / Rugi Bersih</p>
                        <p
                            className={`mt-1.5 text-2xl font-extrabold tabular-nums break-words ${
                                report.net_profit_idr < 0 ? 'text-danger' : 'text-palm'
                            }`}
                        >
                            {formatIdr(report.net_profit_idr)}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted tabular-nums">
                            Masuk {formatIdr(report.total_income_idr)} • Keluar {formatIdr(report.total_expense_idr)}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">HPP Sawit (Titik Impas / kg)</p>
                        <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-earth break-words">
                            {report.hpp_per_kg !== null ? `${formatIdr(report.hpp_per_kg)}/kg` : '-'}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                            Harga minimum TBS agar biaya kebun tertutupi
                        </p>
                    </div>

                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Harga Rata-rata & Margin</p>
                        <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-ink break-words">
                            {report.average_price_per_kg !== null ? `${formatIdr(report.average_price_per_kg)}/kg` : '-'}
                        </p>
                        <p className="mt-1 text-xs font-semibold tabular-nums text-palm">
                            {report.margin_per_kg !== null
                                ? `Margin bersih: ${formatIdr(report.margin_per_kg)}/kg`
                                : 'Belum ada data panen'}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-line bg-surface p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Total Panen & Produktivitas</p>
                        <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-ink break-words">
                            {formatKg(report.total_net_weight_kg)}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted tabular-nums">
                            {report.harvest_count}x panen
                            {report.yield_ton_per_hectare !== null
                                ? ` • ${formatNumberId(report.yield_ton_per_hectare)} Ton/Ha`
                                : ''}
                        </p>
                    </div>
                </div>

                {/* Cashflow Chart + Expense Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Monthly Bar Chart (Responsive SVG) */}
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

                        {report.monthly_series.length === 0 ? (
                            <p className="py-10 text-center text-sm text-ink-muted">
                                Belum ada data arus kas untuk ditampilkan pada periode ini.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {report.monthly_series.map((m) => {
                                    const inPct = Math.round((m.income_idr / maxMonthlyAmount) * 100);
                                    const outPct = Math.round((m.expense_idr / maxMonthlyAmount) * 100);
                                    return (
                                        <div key={m.month} className="space-y-1.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                                <span className="font-bold text-ink">{m.label}</span>
                                                <span
                                                    className={`font-bold tabular-nums ${
                                                        m.net_idr < 0 ? 'text-danger' : 'text-palm'
                                                    }`}
                                                >
                                                    Bersih: {formatIdr(m.net_idr)}
                                                </span>
                                            </div>
                                            <div className="space-y-1">
                                                <div className="h-3 w-full rounded-full bg-surface-muted overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full bg-palm transition-all"
                                                        style={{ width: `${Math.max(inPct, m.income_idr > 0 ? 3 : 0)}%` }}
                                                    />
                                                </div>
                                                <div className="h-3 w-full rounded-full bg-surface-muted overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full bg-danger/80 transition-all"
                                                        style={{ width: `${Math.max(outPct, m.expense_idr > 0 ? 3 : 0)}%` }}
                                                    />
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap justify-between text-[11px] text-ink-muted tabular-nums">
                                                <span>Masuk: {formatIdr(m.income_idr)}</span>
                                                <span>Keluar: {formatIdr(m.expense_idr)}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    {/* Expense Composition */}
                    <section className="lg:col-span-5 min-w-0 rounded-2xl border border-line bg-surface p-5 space-y-4">
                        <h2 className="text-base font-bold text-ink">Komposisi Pengeluaran Kebun</h2>
                        {report.expense_by_category.length === 0 ? (
                            <p className="py-10 text-center text-sm text-ink-muted">Belum ada catatan pengeluaran.</p>
                        ) : (
                            <div className="space-y-3.5">
                                {report.expense_by_category.map((cat) => (
                                    <div key={cat.category_name} className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="font-semibold text-ink truncate">{cat.category_name}</span>
                                            <span className="font-bold tabular-nums text-ink shrink-0">
                                                {formatIdr(cat.amount_idr)} ({cat.share_percent}%)
                                            </span>
                                        </div>
                                        <div className="h-2.5 w-full rounded-full bg-surface-muted overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-amber-earth"
                                                style={{ width: `${Math.min(100, Math.max(cat.share_percent, 2))}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                {/* Estate Breakdown */}
                {report.estate_breakdown.length > 0 && (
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
                                    {report.estate_breakdown.map((row) => (
                                        <tr key={row.id}>
                                            <td className="px-4 py-3 font-bold text-ink">{row.name}</td>
                                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                                                {formatNumberId(row.area_hectares)} Ha
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                                                {formatKg(row.net_weight_kg)}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-amber-earth font-semibold">
                                                {row.hpp_per_kg !== null ? formatIdr(row.hpp_per_kg) : '-'}
                                            </td>
                                            <td
                                                className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                                                    row.net_profit_idr < 0 ? 'text-danger' : 'text-palm'
                                                }`}
                                            >
                                                {formatIdr(row.net_profit_idr)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {/* Dynamic Price Board / Personal Price Log */}
                <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <TrendingUp className="h-5 w-5 text-palm shrink-0" />
                            <h2 className="text-base font-bold text-ink">Riwayat & Catatan Harga TBS per Kg</h2>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowPriceForm((v) => !v)}
                            className="no-print inline-flex h-10 items-center gap-1.5 rounded-xl border border-palm/30 bg-palm-soft px-3.5 text-xs font-bold text-palm hover:bg-palm hover:text-white transition-colors cursor-pointer"
                        >
                            <Plus className="h-4 w-4" />
                            Catat Harga RAM Hari Ini
                        </button>
                    </div>

                    {showPriceForm && (
                        <form
                            onSubmit={submitPriceLog}
                            className="no-print rounded-xl border border-line bg-canvas p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                        >
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Provinsi</label>
                                <input
                                    type="text"
                                    required
                                    value={priceForm.data.province}
                                    onChange={(e) => priceForm.setData('province', e.target.value)}
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Nama RAM / PKS</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="RAM Berkah"
                                    value={priceForm.data.buyer_name}
                                    onChange={(e) => priceForm.setData('buyer_name', e.target.value)}
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Harga (Rp/kg)</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    required
                                    placeholder="3050"
                                    value={priceForm.data.price_per_kg}
                                    onChange={(e) =>
                                        priceForm.setData('price_per_kg', e.target.value.replace(/[^\d]/g, ''))
                                    }
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm font-bold tabular-nums"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-ink-muted">Tanggal</label>
                                <input
                                    type="date"
                                    required
                                    value={priceForm.data.effective_date}
                                    onChange={(e) => priceForm.setData('effective_date', e.target.value)}
                                    className="w-full h-10 rounded-lg border border-line bg-surface px-3 text-sm"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={priceForm.processing}
                                className="h-10 rounded-lg bg-palm px-4 text-xs font-bold text-white hover:bg-palm-hover cursor-pointer"
                            >
                                Simpan Harga
                            </button>
                        </form>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {priceReferences.map((ref) => (
                            <div
                                key={ref.id}
                                className="rounded-xl border border-line bg-canvas/60 p-3.5 flex items-start justify-between gap-2 min-w-0"
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-ink truncate">
                                        {ref.buyer_name || ref.province}
                                    </p>
                                    <p className="text-[11px] text-ink-muted truncate">
                                        {ref.province}
                                        {ref.regency ? ` • ${ref.regency}` : ''} • {formatDateId(ref.effective_date)}
                                    </p>
                                    <p className="mt-1 text-base font-extrabold tabular-nums text-palm">
                                        {formatIdr(ref.price_per_kg)}/kg
                                    </p>
                                </div>
                                {ref.workspace_id !== null && (
                                    <button
                                        type="button"
                                        onClick={() => router.delete(`/price-references/${ref.id}`, { preserveScroll: true })}
                                        className="no-print inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                                        title="Hapus catatan harga"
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
