import { formatDateId, formatIdr, formatKg, todayIsoDate } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, X } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { localDb } from '@/db/localDb';
import { createTransactionLocal, deleteHarvestLocal, deleteTransactionLocal } from '@/db/localRepo';
import AppShell from '@/layouts/AppShell';

export default function TransactionsPage() {
    const { showFlash } = useAuth();
    const today = todayIsoDate();
    const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
    const [to, setTo] = useState(`${today.slice(0, 7)}-31`);
    const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
    const [filterEstate, setFilterEstate] = useState('');
    const [tab, setTab] = useState<'ledger' | 'harvests'>('ledger');
    const [showForm, setShowForm] = useState(false);

    const [txType, setTxType] = useState<'income' | 'expense'>('expense');
    const [categorySlug, setCategorySlug] = useState('pupuk');
    const [estateUuid, setEstateUuid] = useState('');
    const [amountStr, setAmountStr] = useState('');
    const [txDate, setTxDate] = useState(today);
    const [description, setDescription] = useState('');

    const estates = useLiveQuery(() => localDb.estates.filter((e) => !e.deletedAt).sortBy('name'), []) ?? [];
    const categories = useLiveQuery(() => localDb.categories.filter((c) => !c.deletedAt).toArray(), []) ?? [];
    const allTxs = useLiveQuery(() => localDb.transactions.filter((t) => !t.deletedAt).toArray(), []) ?? [];
    const allHarvests = useLiveQuery(() => localDb.harvests.filter((h) => !h.deletedAt).toArray(), []) ?? [];

    const estateMap = useMemo(() => new Map(estates.map((e) => [e.clientUuid, e.name])), [estates]);
    const categoryMap = useMemo(() => new Map(categories.map((c) => [c.slug, c])), [categories]);
    const selectableCategories = useMemo(
        () => categories.filter((c) => c.type === txType).sort((a, b) => a.groupName.localeCompare(b.groupName)),
        [categories, txType],
    );

    const transactions = useMemo(
        () =>
            allTxs
                .filter(
                    (t) =>
                        t.transactionDate >= from &&
                        t.transactionDate <= to &&
                        (filterType === 'all' || t.type === filterType) &&
                        (!filterEstate || t.estateUuid === filterEstate),
                )
                .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.updatedAt.localeCompare(a.updatedAt)),
        [allTxs, from, to, filterType, filterEstate],
    );

    const harvests = useMemo(
        () =>
            allHarvests
                .filter(
                    (h) =>
                        h.harvestDate >= from &&
                        h.harvestDate <= to &&
                        (!filterEstate || h.estateUuid === filterEstate),
                )
                .sort((a, b) => b.harvestDate.localeCompare(a.harvestDate) || b.updatedAt.localeCompare(a.updatedAt)),
        [allHarvests, from, to, filterEstate],
    );

    const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amountIdr, 0);
    const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amountIdr, 0);

    const handleTypeSwitch = (next: 'income' | 'expense') => {
        setTxType(next);
        const first = categories.find((c) => c.type === next);
        if (first) setCategorySlug(first.slug);
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const amountIdr = Number.parseInt(amountStr.replace(/[^\d]/g, ''), 10);
        if (!Number.isFinite(amountIdr) || amountIdr <= 0) return;

        await createTransactionLocal({
            type: txType,
            categorySlug,
            estateUuid: estateUuid || estates[0]?.clientUuid || null,
            amountIdr,
            transactionDate: txDate,
            description: description.trim() || null,
        });

        setAmountStr('');
        setDescription('');
        setShowForm(false);
        showFlash('success', 'Transaksi kas berhasil dicatat.');
    };

    return (
        <AppShell>
            <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Buku Kas Kebun</h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Catat pemasukan & pengeluaran pupuk, perawatan, dan operasional — berfungsi 100% offline.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            if (!estateUuid && estates[0]) setEstateUuid(estates[0].clientUuid);
                            setShowForm((v) => !v);
                        }}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover cursor-pointer"
                    >
                        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{showForm ? 'Tutup Form' : 'Catat Pemasukan / Pengeluaran'}</span>
                    </button>
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Total Pemasukan</p>
                        <p className="mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums text-palm break-words">
                            {formatIdr(totalIncome)}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Total Pengeluaran</p>
                        <p className="mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums text-danger break-words">
                            {formatIdr(totalExpense)}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 min-w-0">
                        <p className="text-xs font-semibold text-ink-muted">Saldo Bersih Periode</p>
                        <p
                            className={`mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums break-words ${
                                totalIncome - totalExpense < 0 ? 'text-danger' : 'text-ink'
                            }`}
                        >
                            {formatIdr(totalIncome - totalExpense)}
                        </p>
                    </div>
                </div>

                {/* Manual Transaction Form */}
                {showForm && (
                    <form
                        onSubmit={(e) => void handleSubmit(e)}
                        className="rounded-2xl border border-palm/30 bg-surface p-4 sm:p-6 space-y-4"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Tambah Catatan Kas Manual</h2>
                            <div className="inline-flex rounded-xl border border-line bg-canvas p-1">
                                <button
                                    type="button"
                                    onClick={() => handleTypeSwitch('expense')}
                                    className={`h-9 rounded-lg px-3.5 text-xs font-bold cursor-pointer ${
                                        txType === 'expense' ? 'bg-danger text-white' : 'text-ink-muted'
                                    }`}
                                >
                                    Pengeluaran
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTypeSwitch('income')}
                                    className={`h-9 rounded-lg px-3.5 text-xs font-bold cursor-pointer ${
                                        txType === 'income' ? 'bg-palm text-white' : 'text-ink-muted'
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
                                    value={categorySlug}
                                    onChange={(e) => setCategorySlug(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm font-medium"
                                >
                                    {selectableCategories.map((c) => (
                                        <option key={c.slug} value={c.slug}>
                                            {c.groupName} — {c.name}
                                        </option>
                                    ))}
                                </select>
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
                                    value={amountStr}
                                    onChange={(e) => setAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                                    placeholder="1200000"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-bold tabular-nums"
                                />
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="tx_date" className="block text-xs font-semibold text-ink-muted">
                                    Tanggal
                                </label>
                                <input
                                    id="tx_date"
                                    type="date"
                                    required
                                    value={txDate}
                                    onChange={(e) => setTxDate(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                                />
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="tx_estate" className="block text-xs font-semibold text-ink-muted">
                                    Kebun / Blok
                                </label>
                                <select
                                    id="tx_estate"
                                    value={estateUuid}
                                    onChange={(e) => setEstateUuid(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                                >
                                    <option value="">Umum (Semua Kebun)</option>
                                    {estates.map((est) => (
                                        <option key={est.clientUuid} value={est.clientUuid}>
                                            {est.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                            <div className="flex-1 space-y-1.5 min-w-0">
                                <label htmlFor="tx_desc" className="block text-xs font-semibold text-ink-muted">
                                    Keterangan
                                </label>
                                <input
                                    id="tx_desc"
                                    type="text"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Contoh: Beli 4 karung NPK Mutiara + upah tebar"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                            <button
                                type="submit"
                                className="h-11 rounded-xl bg-palm px-6 text-sm font-bold text-white hover:bg-palm-hover shrink-0 cursor-pointer"
                            >
                                Simpan Transaksi
                            </button>
                        </div>
                    </form>
                )}

                {/* Live Filter Bar */}
                <div className="rounded-2xl border border-line bg-surface p-4 flex flex-wrap items-end gap-3">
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
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Kebun</label>
                        <select
                            value={filterEstate}
                            onChange={(e) => setFilterEstate(e.target.value)}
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
                    <div className="space-y-1 min-w-[120px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Tipe Kas</label>
                        <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value as 'all' | 'income' | 'expense')}
                            className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm"
                        >
                            <option value="all">Semua</option>
                            <option value="income">Pemasukan</option>
                            <option value="expense">Pengeluaran</option>
                        </select>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap gap-2 border-b border-line pb-2">
                    <button
                        type="button"
                        onClick={() => setTab('ledger')}
                        className={`h-10 rounded-xl px-4 text-sm font-bold cursor-pointer ${
                            tab === 'ledger' ? 'bg-palm text-white' : 'text-ink-muted hover:bg-surface-muted'
                        }`}
                    >
                        Arus Kas ({transactions.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('harvests')}
                        className={`h-10 rounded-xl px-4 text-sm font-bold cursor-pointer ${
                            tab === 'harvests' ? 'bg-palm text-white' : 'text-ink-muted hover:bg-surface-muted'
                        }`}
                    >
                        Riwayat Panen TBS ({harvests.length})
                    </button>
                </div>

                {tab === 'ledger' && (
                    <section className="rounded-2xl border border-line bg-surface overflow-hidden">
                        {transactions.length === 0 ? (
                            <div className="p-8 text-center text-sm text-ink-muted">
                                Belum ada transaksi pada periode ini.
                            </div>
                        ) : (
                            <>
                                {/* Mobile Cards */}
                                <div className="divide-y divide-line md:hidden">
                                    {transactions.map((tx) => {
                                        const cat = categoryMap.get(tx.categorySlug);
                                        return (
                                            <div key={tx.clientUuid} className="p-4 flex items-start justify-between gap-3">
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
                                                            {cat?.name ?? tx.categorySlug}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-ink-muted">
                                                        {formatDateId(tx.transactionDate)} •{' '}
                                                        {tx.estateUuid ? estateMap.get(tx.estateUuid) ?? 'Umum' : 'Umum'}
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
                                                        {formatIdr(tx.amountIdr)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => void deleteTransactionLocal(tx.clientUuid)}
                                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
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
                                            {transactions.map((tx) => {
                                                const cat = categoryMap.get(tx.categorySlug);
                                                return (
                                                    <tr key={tx.clientUuid} className="hover:bg-canvas/60">
                                                        <td className="px-4 py-3 whitespace-nowrap text-ink-muted tabular-nums">
                                                            {formatDateId(tx.transactionDate)}
                                                        </td>
                                                        <td className="px-4 py-3 font-semibold text-ink">
                                                            <div>{cat?.name ?? tx.categorySlug}</div>
                                                            <div className="text-[11px] font-normal text-ink-muted">
                                                                {cat?.groupName}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3 text-ink-muted whitespace-nowrap">
                                                            {tx.estateUuid ? estateMap.get(tx.estateUuid) ?? 'Umum' : 'Umum'}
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
                                                            {formatIdr(tx.amountIdr)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => void deleteTransactionLocal(tx.clientUuid)}
                                                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}
                    </section>
                )}

                {tab === 'harvests' && (
                    <section className="rounded-2xl border border-line bg-surface overflow-hidden">
                        {harvests.length === 0 ? (
                            <div className="p-8 text-center text-sm text-ink-muted">
                                Belum ada catatan panen pada periode ini.
                            </div>
                        ) : (
                            <div className="divide-y divide-line">
                                {harvests.map((h) => (
                                    <div key={h.clientUuid} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-bold text-sm text-ink">{formatDateId(h.harvestDate)}</span>
                                                <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink-muted">
                                                    {h.estateUuid ? estateMap.get(h.estateUuid) ?? 'Umum' : 'Umum'}
                                                </span>
                                            </div>
                                            <p className="text-xs text-ink-muted tabular-nums">
                                                Bruto {formatKg(h.grossWeightKg)} → Netto {formatKg(h.netWeightKg)} @{' '}
                                                <strong>{formatIdr(h.pricePerKgSnapshot)}/kg</strong>
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <p className={`text-base font-extrabold tabular-nums ${h.netRevenueIdr < 0 ? 'text-danger' : 'text-palm'}`}>
                                                {formatIdr(h.netRevenueIdr)}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => void deleteHarvestLocal(h.clientUuid)}
                                                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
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
