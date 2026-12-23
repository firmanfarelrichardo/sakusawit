import { formatDateId, formatIdr, formatKg, todayIsoDate } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, Wallet, X } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { localDb } from '@/db/localDb';
import {
    createCategoryLocal,
    createTransactionLocal,
    deleteCategoryLocal,
    deleteHarvestLocal,
    deleteTransactionLocal,
} from '@/db/localRepo';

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
    const [showNewCategory, setShowNewCategory] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [newCategoryGroup, setNewCategoryGroup] = useState('Kategori Pribadi');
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
        () =>
            categories
                .filter((c) => c.type === txType)
                .sort((a, b) => Number(a.isSystemDefault) - Number(b.isSystemDefault) || a.groupName.localeCompare(b.groupName)),
        [categories, txType],
    );
    const customCategories = useMemo(
        () => selectableCategories.filter((c) => !c.isSystemDefault),
        [selectableCategories],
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
    const netBalance = totalIncome - totalExpense;
    const totalFlow = Math.max(1, totalIncome + totalExpense);
    const incomePct = totalIncome + totalExpense > 0 ? Math.round((totalIncome / totalFlow) * 100) : 50;
    const expensePct = 100 - incomePct;

    const handleTypeSwitch = (next: 'income' | 'expense') => {
        setTxType(next);
        setShowNewCategory(false);
        const first = categories.find((c) => c.type === next);
        if (first) setCategorySlug(first.slug);
    };

    const handleCreateCategory = async () => {
        const trimmed = newCategoryName.trim();
        if (trimmed.length < 2) {
            showFlash('error', 'Nama kategori minimal 2 karakter.');
            return;
        }
        const created = await createCategoryLocal({
            type: txType,
            name: trimmed,
            groupName: newCategoryGroup.trim() || 'Kategori Pribadi',
        });
        setCategorySlug(created.slug);
        setNewCategoryName('');
        setShowNewCategory(false);
        showFlash('success', `Kategori "${created.name}" ditambahkan & siap dipakai.`);
    };

    const handleDeleteCustomCategory = async (clientUuid: string, slug: string) => {
        await deleteCategoryLocal(clientUuid);
        if (categorySlug === slug) {
            const fallback = selectableCategories.find((c) => c.slug !== slug);
            if (fallback) setCategorySlug(fallback.slug);
        }
        showFlash('success', 'Kategori pribadi dihapus.');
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
        <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Buku Kas Kebun</h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Catat pemasukan dan pengeluaran pupuk, perawatan, serta operasional kebun.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            if (!estateUuid && estates[0]) setEstateUuid(estates[0].clientUuid);
                            setShowForm((v) => !v);
                        }}
                        className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold cursor-pointer"
                    >
                        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{showForm ? 'Tutup Form' : 'Catat Kas Manual'}</span>
                    </button>
                </div>

                {/* Hero KPI Card + Income/Expense Split */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="animate-card-in stagger-1 glass-card-interactive lg:col-span-6 glass-card rounded-[28px] p-5 sm:p-6 bg-gradient-to-br from-palm-soft/45 via-white/20 to-lime-soft/45 dark:from-palm-soft/75 dark:via-transparent dark:to-lime-soft/45 space-y-3 min-w-0">
                        <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                            Saldo Bersih Periode
                        </span>
                        <p
                            className={`text-3xl sm:text-4xl font-extrabold tracking-tight font-num break-words ${
                                netBalance < 0 ? 'text-danger' : 'text-ink'
                            }`}
                        >
                            {formatIdr(netBalance)}
                        </p>
                        <div className="space-y-1.5 pt-1">
                            <div className="flex h-2 w-full gap-1">
                                <div
                                    className="animate-bar-grow h-full rounded-full bg-[#9ae5bc] transition-all duration-500 ease-out"
                                    style={{ width: `${Math.max(incomePct, 4)}%` }}
                                />
                                <div
                                    className="animate-bar-grow h-full rounded-full bg-[#f8c6b8] transition-all duration-500 ease-out"
                                    style={{ width: `${Math.max(expensePct, 4)}%` }}
                                />
                            </div>
                            <div className="flex justify-between text-[11px] font-semibold text-ink-muted font-num">
                                <span>Masuk {incomePct}%</span>
                                <span>Keluar {expensePct}%</span>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="animate-card-in stagger-2 glass-card-interactive glass-card rounded-[24px] p-5 flex flex-col justify-between gap-3 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-ink-muted">Total Pemasukan</span>
                                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-palm-soft text-palm shrink-0">
                                    <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
                                </span>
                            </div>
                            <p className="text-2xl font-extrabold font-num text-palm break-words">
                                {formatIdr(totalIncome)}
                            </p>
                        </div>

                        <div className="animate-card-in stagger-3 glass-card-interactive glass-card rounded-[24px] p-5 flex flex-col justify-between gap-3 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-ink-muted">Total Pengeluaran</span>
                                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-soft text-amber-earth shrink-0">
                                    <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
                                </span>
                            </div>
                            <p className="text-2xl font-extrabold font-num text-danger break-words">
                                {formatIdr(totalExpense)}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Manual Transaction Form */}
                {showForm && (
                    <form
                        onSubmit={(e) => void handleSubmit(e)}
                        className="animate-pop-in glass-card-strong rounded-[28px] p-5 sm:p-6 space-y-4"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Tambah Catatan Kas Manual</h2>
                            <div className="glass-inset inline-flex rounded-full p-1">
                                <button
                                    type="button"
                                    onClick={() => handleTypeSwitch('expense')}
                                    className={`h-9 rounded-full px-4 text-xs font-bold transition-all cursor-pointer ${
                                        txType === 'expense'
                                            ? 'bg-danger text-white dark:text-[#28090C] shadow-xs'
                                            : 'text-ink-muted hover:text-ink'
                                    }`}
                                >
                                    Pengeluaran
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTypeSwitch('income')}
                                    className={`h-9 rounded-full px-4 text-xs font-bold transition-all cursor-pointer ${
                                        txType === 'income'
                                            ? 'bg-palm text-white dark:text-[#0B2417] shadow-xs'
                                            : 'text-ink-muted hover:text-ink'
                                    }`}
                                >
                                    Pemasukan
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor="tx_category" className="block text-xs font-semibold text-ink-muted">
                                        Kategori
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setShowNewCategory((v) => !v)}
                                        className="text-[11px] font-bold text-palm hover:underline cursor-pointer"
                                    >
                                        {showNewCategory ? 'Batal' : '+ Kategori Baru'}
                                    </button>
                                </div>
                                <select
                                    id="tx_category"
                                    value={showNewCategory ? '__custom__' : categorySlug}
                                    onChange={(e) => {
                                        if (e.target.value === '__custom__') {
                                            setShowNewCategory(true);
                                            return;
                                        }
                                        setShowNewCategory(false);
                                        setCategorySlug(e.target.value);
                                    }}
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-medium"
                                >
                                    {selectableCategories.map((c) => (
                                        <option key={c.slug} value={c.slug}>
                                            {c.groupName} — {c.name}
                                            {!c.isSystemDefault ? ' (Pribadi)' : ''}
                                        </option>
                                    ))}
                                    <option value="__custom__">+ Tambah kategori sendiri...</option>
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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-bold font-num"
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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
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

                        {showNewCategory && (
                            <div className="animate-pop-in glass-inset rounded-2xl p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-ink">
                                        Buat Kategori {txType === 'expense' ? 'Pengeluaran' : 'Pemasukan'} Baru
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setShowNewCategory(false)}
                                        className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                                    >
                                        Tutup
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <input
                                        type="text"
                                        value={newCategoryName}
                                        onChange={(e) => setNewCategoryName(e.target.value)}
                                        placeholder="Nama kategori (mis. Bibit Sisipan, Sewa Alat)"
                                        className="glass-input sm:col-span-2 h-11 rounded-xl px-3.5 text-sm"
                                    />
                                    <input
                                        type="text"
                                        value={newCategoryGroup}
                                        onChange={(e) => setNewCategoryGroup(e.target.value)}
                                        placeholder="Kelompok (mis. Kategori Pribadi)"
                                        className="glass-input h-11 rounded-xl px-3.5 text-sm"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-[11px] text-ink-muted">
                                        Kategori baru tersimpan lokal (offline) dan otomatis sinkron ke cloud.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => void handleCreateCategory()}
                                        className="btn-primary-pill h-10 rounded-full px-4 text-xs font-bold cursor-pointer"
                                    >
                                        Simpan Kategori Baru
                                    </button>
                                </div>
                            </div>
                        )}

                        {customCategories.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-semibold text-ink-muted">Kategori pribadi Anda:</span>
                                {customCategories.map((c) => (
                                    <span
                                        key={c.clientUuid}
                                        className="glass-chip inline-flex items-center gap-1.5 rounded-full pl-3 pr-1.5 py-1 text-xs font-semibold text-ink"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowNewCategory(false);
                                                setCategorySlug(c.slug);
                                            }}
                                            className="cursor-pointer hover:text-palm"
                                        >
                                            {c.name}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void handleDeleteCustomCategory(c.clientUuid, c.slug)}
                                            aria-label={`Hapus kategori ${c.name}`}
                                            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}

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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                                />
                            </div>
                            <button
                                type="submit"
                                className="btn-primary-pill h-11 rounded-full px-6 text-sm font-bold shrink-0 cursor-pointer"
                            >
                                Simpan Transaksi
                            </button>
                        </div>
                    </form>
                )}

                {/* Live Filter Bar */}
                <div className="glass-card rounded-[24px] p-4 flex flex-wrap items-end gap-3">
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
                    <div className="space-y-1 min-w-[130px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Kebun</label>
                        <select
                            value={filterEstate}
                            onChange={(e) => setFilterEstate(e.target.value)}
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
                    <div className="space-y-1 min-w-[120px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Tipe Kas</label>
                        <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value as 'all' | 'income' | 'expense')}
                            className="glass-input w-full h-11 rounded-2xl px-3 text-sm"
                        >
                            <option value="all">Semua</option>
                            <option value="income">Pemasukan</option>
                            <option value="expense">Pengeluaran</option>
                        </select>
                    </div>
                </div>

                {/* Segmented Pill Tabs (Reference 1 Style) */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="glass-inset inline-flex rounded-full p-1 gap-1">
                        <button
                            type="button"
                            onClick={() => setTab('ledger')}
                            className={`h-10 rounded-full px-4 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                tab === 'ledger'
                                    ? 'btn-ink-pill'
                                    : 'text-ink-muted hover:text-ink hover:bg-white/50 dark:hover:bg-white/10'
                            }`}
                        >
                            Arus Kas ({transactions.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('harvests')}
                            className={`h-10 rounded-full px-4 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                tab === 'harvests'
                                    ? 'btn-ink-pill'
                                    : 'text-ink-muted hover:text-ink hover:bg-white/50 dark:hover:bg-white/10'
                            }`}
                        >
                            Riwayat Panen TBS ({harvests.length})
                        </button>
                    </div>
                </div>

                {tab === 'ledger' && (
                    <section className="animate-card-in glass-card rounded-[28px] overflow-hidden">
                        {transactions.length === 0 ? (
                            <div className="p-10 text-center space-y-2">
                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-palm-soft text-palm">
                                    <Wallet className="h-5 w-5" strokeWidth={1.85} />
                                </div>
                                <p className="text-sm font-bold text-ink">Belum ada transaksi pada periode ini</p>
                                <p className="text-xs text-ink-muted">
                                    Simpan hasil panen dari Kalkulator atau klik &ldquo;Catat Kas Manual&rdquo; di atas.
                                </p>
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
                                                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full shrink-0 ${
                                                                tx.type === 'income'
                                                                    ? 'bg-palm-soft text-palm'
                                                                    : 'bg-amber-soft text-amber-earth'
                                                            }`}
                                                        >
                                                            {tx.type === 'income' ? (
                                                                <ArrowDownLeft className="h-4 w-4" strokeWidth={2} />
                                                            ) : (
                                                                <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
                                                            )}
                                                        </span>
                                                        <span className="text-sm font-bold text-ink truncate">
                                                            {cat?.name ?? tx.categorySlug}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-ink-muted pl-10">
                                                        {formatDateId(tx.transactionDate)} •{' '}
                                                        {tx.estateUuid ? estateMap.get(tx.estateUuid) ?? 'Umum' : 'Umum'}
                                                    </p>
                                                    {tx.description && (
                                                        <p className="text-xs text-ink-muted pl-10 break-words">{tx.description}</p>
                                                    )}
                                                </div>
                                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                                    <span
                                                        className={`text-sm font-extrabold font-num ${
                                                            tx.type === 'income' ? 'text-palm' : 'text-danger'
                                                        }`}
                                                    >
                                                        {tx.type === 'income' ? '+' : '-'}
                                                        {formatIdr(tx.amountIdr)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => void deleteTransactionLocal(tx.clientUuid)}
                                                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                                        aria-label="Hapus transaksi"
                                                    >
                                                        <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Desktop Table */}
                                <div className="hidden md:block w-full overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="border-b border-line bg-white/45 dark:bg-white/5 text-[11px] uppercase tracking-wider text-ink-muted">
                                            <tr>
                                                <th className="px-5 py-3.5 font-bold whitespace-nowrap">Tanggal</th>
                                                <th className="px-5 py-3.5 font-bold">Kategori</th>
                                                <th className="px-5 py-3.5 font-bold">Kebun</th>
                                                <th className="px-5 py-3.5 font-bold">Keterangan</th>
                                                <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Nominal</th>
                                                <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-line">
                                            {transactions.map((tx) => {
                                                const cat = categoryMap.get(tx.categorySlug);
                                                return (
                                                    <tr key={tx.clientUuid} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                                                        <td className="px-5 py-3.5 whitespace-nowrap text-ink-muted font-num text-xs font-semibold">
                                                            {formatDateId(tx.transactionDate)}
                                                        </td>
                                                        <td className="px-5 py-3.5 font-semibold text-ink">
                                                            <div className="flex items-center gap-2.5">
                                                                <span
                                                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full shrink-0 ${
                                                                        tx.type === 'income'
                                                                            ? 'bg-palm-soft text-palm'
                                                                            : 'bg-amber-soft text-amber-earth'
                                                                    }`}
                                                                >
                                                                    {tx.type === 'income' ? (
                                                                        <ArrowDownLeft className="h-3.5 w-3.5" />
                                                                    ) : (
                                                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                                                    )}
                                                                </span>
                                                                <div>
                                                                    <div>{cat?.name ?? tx.categorySlug}</div>
                                                                    <div className="text-[11px] font-normal text-ink-muted">
                                                                        {cat?.groupName}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-ink-muted whitespace-nowrap">
                                                            <span className="glass-chip rounded-full px-2.5 py-0.5 text-xs font-semibold text-ink">
                                                                {tx.estateUuid ? estateMap.get(tx.estateUuid) ?? 'Umum' : 'Umum'}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-ink-muted max-w-xs break-words">
                                                            {tx.description || '-'}
                                                        </td>
                                                        <td
                                                            className={`px-5 py-3.5 text-right font-bold font-num whitespace-nowrap ${
                                                                tx.type === 'income' ? 'text-palm' : 'text-danger'
                                                            }`}
                                                        >
                                                            {tx.type === 'income' ? '+' : '-'}
                                                            {formatIdr(tx.amountIdr)}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => void deleteTransactionLocal(tx.clientUuid)}
                                                                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                                                                aria-label="Hapus transaksi"
                                                            >
                                                                <Trash2 className="h-4 w-4" strokeWidth={1.85} />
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
                    <section className="animate-card-in glass-card rounded-[28px] overflow-hidden">
                        {harvests.length === 0 ? (
                            <div className="p-10 text-center text-sm text-ink-muted">
                                Belum ada catatan panen pada periode ini.
                            </div>
                        ) : (
                            <div className="divide-y divide-line">
                                {harvests.map((h) => (
                                    <div key={h.clientUuid} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 hover:bg-white/35 dark:hover:bg-white/5 transition-colors">
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-bold text-sm text-ink">{formatDateId(h.harvestDate)}</span>
                                                <span className="rounded-full bg-palm-soft/90 px-2.5 py-0.5 text-[11px] font-bold text-palm">
                                                    {h.estateUuid ? estateMap.get(h.estateUuid) ?? 'Umum' : 'Umum'}
                                                </span>
                                            </div>
                                            <p className="text-xs text-ink-muted font-num">
                                                Bruto {formatKg(h.grossWeightKg)} → Netto {formatKg(h.netWeightKg)} @{' '}
                                                <strong className="text-ink">{formatIdr(h.pricePerKgSnapshot)}/kg</strong>
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <p
                                                className={`text-base font-extrabold font-num ${
                                                    h.netRevenueIdr < 0 ? 'text-danger' : 'text-palm'
                                                }`}
                                            >
                                                {formatIdr(h.netRevenueIdr)}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => void deleteHarvestLocal(h.clientUuid)}
                                                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                                                aria-label="Hapus panen"
                                            >
                                                <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}
            </div>
    );
}
