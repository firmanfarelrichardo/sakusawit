import { Head, router, useForm } from '@inertiajs/react';
import {
    ArrowDownLeft,
    ArrowUpRight,
    Filter,
    Plus,
    Trash2,
    X,
} from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import AppShell from '@/layouts/AppShell';
import { formatDateId, formatIdr, formatKg } from '@/lib/format';
import type { Estate, HarvestRecord, TransactionCategory, TransactionItem } from '@/types/sawit';

interface TransactionsPageProps {
    filters: {
        type: 'all' | 'income' | 'expense';
        estate_id: number | null;
        from: string;
        to: string;
    };
    summary: {
        total_income_idr: number;
        total_expense_idr: number;
        net_balance_idr: number;
    };
    transactions: TransactionItem[];
    harvests: HarvestRecord[];
    estates: Estate[];
    categories: TransactionCategory[];
}

export default function TransactionsIndex({
    filters,
    summary,
    transactions,
    harvests,
    estates,
    categories,
}: TransactionsPageProps) {
    const [tab, setTab] = useState<'ledger' | 'harvests'>('ledger');
    const [showForm, setShowForm] = useState(false);

    const [filterType, setFilterType] = useState(filters.type);
    const [filterEstate, setFilterEstate] = useState(filters.estate_id ? String(filters.estate_id) : '');
    const [filterFrom, setFilterFrom] = useState(filters.from);
    const [filterTo, setFilterTo] = useState(filters.to);

    const defaultExpenseCategory = categories.find((c) => c.type === 'expense' && c.slug === 'pupuk')
        ?? categories.find((c) => c.type === 'expense');

    const { data, setData, post, processing, errors, reset } = useForm({
        type: 'expense' as 'income' | 'expense',
        category_id: defaultExpenseCategory ? String(defaultExpenseCategory.id) : '',
        estate_id: estates[0] ? String(estates[0].id) : '',
        amount_idr: '',
        transaction_date: new Date().toISOString().slice(0, 10),
        description: '',
    });

    const filteredCategories = useMemo(
        () => categories.filter((c) => c.type === data.type),
        [categories, data.type],
    );

    const handleTypeChange = (nextType: 'income' | 'expense') => {
        const firstMatching = categories.find((c) => c.type === nextType);
        setData((prev) => ({
            ...prev,
            type: nextType,
            category_id: firstMatching ? String(firstMatching.id) : '',
        }));
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        post('/transactions', {
            preserveScroll: true,
            onSuccess: () => {
                reset('amount_idr', 'description');
                setShowForm(false);
            },
        });
    };

    const applyFilters = (e: FormEvent) => {
        e.preventDefault();
        router.get(
            '/transactions',
            {
                type: filterType === 'all' ? undefined : filterType,
                estate_id: filterEstate || undefined,
                from: filterFrom,
                to: filterTo,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleDeleteTx = (id: number) => {
        if (!window.confirm('Hapus transaksi kas ini?')) return;
        router.delete(`/transactions/${id}`, { preserveScroll: true });
    };

    const handleDeleteHarvest = (id: number) => {
        if (!window.confirm('Hapus catatan panen ini beserta seluruh pemasukan & biaya panen terkait?')) return;
        router.delete(`/harvests/${id}`, { preserveScroll: true });
    };

    return (
        <AppShell>
            <Head title="Buku Kas Kebun" />

            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Buku Kas Kebun
                        </h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Catat dan pantau seluruh pemasukan panen serta pengeluaran pupuk, perawatan, dan operasional.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowForm((v) => !v)}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover transition-colors cursor-pointer"
                    >
                        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{showForm ? 'Tutup Form' : 'Catat Pemasukan / Pengeluaran'}</span>
                    </button>
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Total Pemasukan</p>
                        <p className="mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums text-palm break-words">
                            {formatIdr(summary.total_income_idr)}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Total Pengeluaran</p>
                        <p className="mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums text-danger break-words">
                            {formatIdr(summary.total_expense_idr)}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Saldo Bersih Periode</p>
                        <p
                            className={`mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums break-words ${
                                summary.net_balance_idr < 0 ? 'text-danger' : 'text-ink'
                            }`}
                        >
                            {formatIdr(summary.net_balance_idr)}
                        </p>
                    </div>
                </div>

                {/* Add Transaction Form */}
                {showForm && (
                    <form
                        onSubmit={handleSubmit}
                        className="rounded-2xl border border-palm/30 bg-surface p-4 sm:p-6 space-y-4"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Tambah Catatan Kas Manual</h2>
                            <div className="inline-flex rounded-xl border border-line bg-canvas p-1">
                                <button
                                    type="button"
                                    onClick={() => handleTypeChange('expense')}
                                    className={`h-9 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                                        data.type === 'expense'
                                            ? 'bg-danger text-white'
                                            : 'text-ink-muted hover:text-ink'
                                    }`}
                                >
                                    Pengeluaran
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTypeChange('income')}
                                    className={`h-9 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                                        data.type === 'income'
                                            ? 'bg-palm text-white'
                                            : 'text-ink-muted hover:text-ink'
                                    }`}
                                >
                                    Pemasukan
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="tx_category" className="block text-xs font-semibold text-ink-muted">
                                    Kategori
                                </label>
                                <select
                                    id="tx_category"
                                    value={data.category_id}
                                    onChange={(e) => setData('category_id', e.target.value)}
                                    required
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm font-medium text-ink"
                                >
                                    {filteredCategories.map((cat) => (
                                        <option key={cat.id} value={cat.id}>
                                            {cat.group_name} — {cat.name}
                                        </option>
                                    ))}
                                </select>
                                {errors.category_id && <p className="text-xs text-danger">{errors.category_id}</p>}
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="tx_amount" className="block text-xs font-semibold text-ink-muted">
                                    Nominal (Rp)
                                </label>
                                <input
                                    id="tx_amount"
                                    type="text"
                                    inputMode="numeric"
                                    required
                                    value={data.amount_idr}
                                    onChange={(e) => setData('amount_idr', e.target.value.replace(/[^\d]/g, ''))}
                                    placeholder="Contoh: 1200000"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-bold tabular-nums text-ink"
                                />
                                {errors.amount_idr && <p className="text-xs text-danger">{errors.amount_idr}</p>}
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="tx_date" className="block text-xs font-semibold text-ink-muted">
                                    Tanggal
                                </label>
                                <input
                                    id="tx_date"
                                    type="date"
                                    required
                                    value={data.transaction_date}
                                    onChange={(e) => setData('transaction_date', e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm font-medium text-ink"
                                />
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="tx_estate" className="block text-xs font-semibold text-ink-muted">
                                    Kebun / Blok
                                </label>
                                <select
                                    id="tx_estate"
                                    value={data.estate_id}
                                    onChange={(e) => setData('estate_id', e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm font-medium text-ink"
                                >
                                    <option value="">Umum (Semua Kebun)</option>
                                    {estates.map((est) => (
                                        <option key={est.id} value={est.id}>
                                            {est.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                            <div className="flex-1 space-y-1.5 min-w-0">
                                <label htmlFor="tx_desc" className="block text-xs font-semibold text-ink-muted">
                                    Keterangan (Pupuk, Merk, Jumlah Sak, Upah, dll)
                                </label>
                                <input
                                    id="tx_desc"
                                    type="text"
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    placeholder="Contoh: Beli 4 karung NPK Mutiara + upah tebar"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={processing}
                                className="h-11 rounded-xl bg-palm px-6 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
                            >
                                {processing ? 'Menyimpan...' : 'Simpan Transaksi'}
                            </button>
                        </div>
                    </form>
                )}

                {/* Filter Bar */}
                <form
                    onSubmit={applyFilters}
                    className="rounded-2xl border border-line bg-surface p-4 flex flex-wrap items-end gap-3"
                >
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label htmlFor="f_from" className="block text-xs font-semibold text-ink-muted">
                            Dari Tanggal
                        </label>
                        <input
                            id="f_from"
                            type="date"
                            value={filterFrom}
                            onChange={(e) => setFilterFrom(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label htmlFor="f_to" className="block text-xs font-semibold text-ink-muted">
                            Sampai Tanggal
                        </label>
                        <input
                            id="f_to"
                            type="date"
                            value={filterTo}
                            onChange={(e) => setFilterTo(e.target.value)}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        />
                    </div>
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label htmlFor="f_estate" className="block text-xs font-semibold text-ink-muted">
                            Kebun
                        </label>
                        <select
                            id="f_estate"
                            value={filterEstate}
                            onChange={(e) => setFilterEstate(e.target.value)}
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
                    <div className="space-y-1 min-w-[120px] flex-1">
                        <label htmlFor="f_type" className="block text-xs font-semibold text-ink-muted">
                            Tipe Kas
                        </label>
                        <select
                            id="f_type"
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value as 'all' | 'income' | 'expense')}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        >
                            <option value="all">Semua</option>
                            <option value="income">Pemasukan</option>
                            <option value="expense">Pengeluaran</option>
                        </select>
                    </div>
                    <button
                        type="submit"
                        className="h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-muted px-4 text-sm font-bold text-ink hover:bg-line/50 transition-colors cursor-pointer"
                    >
                        <Filter className="h-4 w-4" />
                        Terapkan
                    </button>
                </form>

                {/* Tabs */}
                <div className="flex flex-wrap gap-2 border-b border-line pb-2">
                    <button
                        type="button"
                        onClick={() => setTab('ledger')}
                        className={`h-10 rounded-xl px-4 text-sm font-bold transition-colors cursor-pointer ${
                            tab === 'ledger' ? 'bg-palm text-white' : 'text-ink-muted hover:bg-surface-muted'
                        }`}
                    >
                        Arus Kas ({transactions.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('harvests')}
                        className={`h-10 rounded-xl px-4 text-sm font-bold transition-colors cursor-pointer ${
                            tab === 'harvests' ? 'bg-palm text-white' : 'text-ink-muted hover:bg-surface-muted'
                        }`}
                    >
                        Riwayat Panen TBS ({harvests.length})
                    </button>
                </div>

                {/* Ledger Tab */}
                {tab === 'ledger' && (
                    <section className="rounded-2xl border border-line bg-surface overflow-hidden">
                        {transactions.length === 0 ? (
                            <div className="p-8 text-center space-y-2">
                                <p className="text-sm font-bold text-ink">Belum ada transaksi di periode ini.</p>
                                <p className="text-xs text-ink-muted">
                                    Simpan hasil hitungan dari Kalkulator TBS atau tambahkan pengeluaran kebun secara manual.
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Mobile Stacked Cards */}
                                <div className="divide-y divide-line md:hidden">
                                    {transactions.map((tx) => (
                                        <div key={tx.id} className="p-4 flex items-start justify-between gap-3">
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full shrink-0 ${
                                                            tx.type === 'income'
                                                                ? 'bg-palm-soft text-palm'
                                                                : 'bg-danger-soft text-danger'
                                                        }`}
                                                    >
                                                        {tx.type === 'income' ? (
                                                            <ArrowDownLeft className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <ArrowUpRight className="h-3.5 w-3.5" />
                                                        )}
                                                    </span>
                                                    <span className="text-sm font-bold text-ink truncate">
                                                        {tx.category?.name ?? 'Transaksi'}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-ink-muted break-words">
                                                    {formatDateId(tx.transaction_date)}
                                                    {tx.estate ? ` • ${tx.estate.name}` : ' • Umum'}
                                                </p>
                                                {tx.description && (
                                                    <p className="text-xs text-ink-muted break-words">{tx.description}</p>
                                                )}
                                            </div>
                                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                                                <span
                                                    className={`text-sm font-extrabold tabular-nums ${
                                                        tx.type === 'income' ? 'text-palm' : 'text-danger'
                                                    }`}
                                                >
                                                    {tx.type === 'income' ? '+' : '-'}
                                                    {formatIdr(tx.amount_idr)}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteTx(tx.id)}
                                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                                    title="Hapus transaksi"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Desktop Table */}
                                <div className="hidden md:block w-full overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="border-b border-line bg-surface-muted/70 text-xs uppercase tracking-wider text-ink-muted">
                                            <tr>
                                                <th className="px-4 py-3 font-semibold whitespace-nowrap">Tanggal</th>
                                                <th className="px-4 py-3 font-semibold">Kategori</th>
                                                <th className="px-4 py-3 font-semibold">Kebun</th>
                                                <th className="px-4 py-3 font-semibold">Keterangan</th>
                                                <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Nominal</th>
                                                <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-line">
                                            {transactions.map((tx) => (
                                                <tr key={tx.id} className="hover:bg-canvas/60">
                                                    <td className="px-4 py-3 whitespace-nowrap text-ink-muted tabular-nums">
                                                        {formatDateId(tx.transaction_date)}
                                                    </td>
                                                    <td className="px-4 py-3 font-semibold text-ink">
                                                        <div>{tx.category?.name ?? '-'}</div>
                                                        <div className="text-[11px] font-normal text-ink-muted">
                                                            {tx.category?.group_name}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-ink-muted whitespace-nowrap">
                                                        {tx.estate?.name ?? 'Umum'}
                                                    </td>
                                                    <td className="px-4 py-3 text-ink-muted max-w-xs break-words">
                                                        {tx.description || '-'}
                                                    </td>
                                                    <td
                                                        className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                                                            tx.type === 'income' ? 'text-palm' : 'text-danger'
                                                        }`}
                                                    >
                                                        {tx.type === 'income' ? '+' : '-'}
                                                        {formatIdr(tx.amount_idr)}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteTx(tx.id)}
                                                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                                            title="Hapus transaksi"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}
                    </section>
                )}

                {/* Harvest Records Tab */}
                {tab === 'harvests' && (
                    <section className="rounded-2xl border border-line bg-surface overflow-hidden">
                        {harvests.length === 0 ? (
                            <div className="p-8 text-center text-sm text-ink-muted">
                                Belum ada riwayat panen TBS di periode ini.
                            </div>
                        ) : (
                            <div className="divide-y divide-line">
                                {harvests.map((h) => (
                                    <div key={h.id} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-bold text-sm text-ink">
                                                    {formatDateId(h.harvest_date)}
                                                </span>
                                                <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink-muted">
                                                    {h.estate?.name ?? 'Umum'}
                                                </span>
                                                {h.buyer_ram_name && (
                                                    <span className="text-xs text-ink-muted">{h.buyer_ram_name}</span>
                                                )}
                                            </div>
                                            <p className="text-xs text-ink-muted tabular-nums">
                                                Bruto {formatKg(h.gross_weight_kg)} → Netto {formatKg(h.net_weight_kg)} @{' '}
                                                <strong>{formatIdr(h.price_per_kg_snapshot)}/kg</strong>
                                                {h.bjr_kg ? ` • BJR ${h.bjr_kg} kg` : ''}
                                            </p>
                                            <p className="text-xs text-ink-muted tabular-nums">
                                                Kotor {formatIdr(h.gross_revenue_idr)} • Biaya Panen {formatIdr(h.harvest_cost_total_idr)}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <div className="text-right">
                                                <p className={`text-base font-extrabold tabular-nums ${h.net_revenue_idr < 0 ? 'text-danger' : 'text-palm'}`}>
                                                    {formatIdr(h.net_revenue_idr)}
                                                </p>
                                                <p className="text-[11px] text-ink-muted">Bersih</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteHarvest(h.id)}
                                                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                                title="Hapus panen"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}
            </div>
        </AppShell>
    );
}
