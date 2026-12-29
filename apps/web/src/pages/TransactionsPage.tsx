import { formatDateId, formatIdr, formatKg, type HarvestInput, todayIsoDate } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, SlidersHorizontal, Trash2, Wallet, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CategoryManagerModal } from '@/components/CategoryManagerModal';
import { CategoryPicker } from '@/components/CategoryPicker';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { EditHarvestModal } from '@/components/EditHarvestModal';
import { GlassSelect } from '@/components/GlassSelect';
import { useAuth } from '@/context/AuthContext';
import { type LocalCategory, type LocalHarvest, type LocalTransaction, localDb } from '@/db/localDb';
import {
    createCategoryLocal,
    createTransactionLocal,
    deleteCategoryLocal,
    deleteHarvestLocal,
    deleteTransactionLocal,
    renameCategoryGroupLocal,
    updateCategoryLocal,
    updateHarvestLocal,
    updateTransactionLocal,
} from '@/db/localRepo';
import { formatIntegerInput, parseIntegerInput } from '@/lib/numberInput';

export default function TransactionsPage() {
    const { showFlash } = useAuth();
    const today = todayIsoDate();
    const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
    const [to, setTo] = useState(`${today.slice(0, 7)}-31`);
    const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
    const [filterEstate, setFilterEstate] = useState('');
    const [tab, setTab] = useState<'ledger' | 'harvests'>('ledger');
    const [showForm, setShowForm] = useState(false);
    const [editingTxUuid, setEditingTxUuid] = useState<string | null>(null);
    const [editingHarvest, setEditingHarvest] = useState<{
        record: LocalHarvest;
        fromLedger: boolean;
    } | null>(null);
    const [showCategoryManager, setShowCategoryManager] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<
        | { kind: 'tx'; clientUuid: string; label: string }
        | { kind: 'harvest'; clientUuid: string; label: string }
        | null
    >(null);

    const [txType, setTxType] = useState<'income' | 'expense'>('expense');
    const [categorySlug, setCategorySlug] = useState('pupuk');
    const [estateUuid, setEstateUuid] = useState('');
    const [amountStr, setAmountStr] = useState('');
    const [txDate, setTxDate] = useState(today);
    const [description, setDescription] = useState('');

    const estates = useLiveQuery(() => localDb.estates.filter((e) => !e.deletedAt).sortBy('name'), []) ?? [];
    const allCategories = useLiveQuery(() => localDb.categories.toArray(), []) ?? [];
    const categories = useMemo(() => allCategories.filter((c) => !c.deletedAt), [allCategories]);
    const allTxs = useLiveQuery(() => localDb.transactions.filter((t) => !t.deletedAt).toArray(), []) ?? [];
    const allHarvests = useLiveQuery(() => localDb.harvests.filter((h) => !h.deletedAt).toArray(), []) ?? [];

    const estateMap = useMemo(() => new Map(estates.map((e) => [e.clientUuid, e.name])), [estates]);
    const harvestMap = useMemo(
        () => new Map(allHarvests.map((h) => [h.clientUuid, h])),
        [allHarvests],
    );
    const categoryMap = useMemo(() => {
        const map = new Map<string, LocalCategory>();
        for (const c of allCategories) {
            const prev = map.get(c.slug);
            if (!prev || (!c.deletedAt && Boolean(prev.deletedAt)) || (Boolean(c.deletedAt) === Boolean(prev.deletedAt) && c.updatedAt >= prev.updatedAt)) {
                map.set(c.slug, c);
            }
        }
        return map;
    }, [allCategories]);
    const usageCountByKey = useMemo(() => {
        const counts = new Map<string, number>();
        for (const tx of allTxs) {
            const key = `${tx.type}:${tx.categorySlug}`;
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return counts;
    }, [allTxs]);
    const selectableCategories = useMemo(() => {
        const deduped = new Map<string, (typeof categories)[number]>();
        for (const c of categories) {
            if (c.type !== txType) continue;
            const existing = deduped.get(c.slug);
            if (!existing || c.updatedAt >= existing.updatedAt) {
                deduped.set(c.slug, c);
            }
        }
        if (editingTxUuid && categorySlug && !deduped.has(categorySlug)) {
            const archived = allCategories.find((c) => c.slug === categorySlug && c.type === txType);
            if (archived) deduped.set(archived.slug, archived);
        }
        return Array.from(deduped.values()).sort(
            (a, b) => Number(a.isSystemDefault) - Number(b.isSystemDefault) || a.groupName.localeCompare(b.groupName),
        );
    }, [categories, allCategories, txType, editingTxUuid, categorySlug]);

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
        const first = categories.find((c) => c.type === next);
        if (first) setCategorySlug(first.slug);
    };

    const handleCreateCategory = async (input: { name: string; groupName: string }) => {
        const trimmed = input.name.trim();
        if (trimmed.length < 2) {
            showFlash('error', 'Nama kategori minimal 2 karakter.');
            return;
        }
        const created = await createCategoryLocal({
            type: txType,
            name: trimmed,
            groupName: input.groupName.trim() || 'Kategori Pribadi',
        });
        setCategorySlug(created.slug);
        showFlash('success', `Kategori "${created.name}" ditambahkan & siap dipakai.`);
    };

    const handleCreateFromModal = async (input: { type: 'income' | 'expense'; name: string; groupName: string }) => {
        const created = await createCategoryLocal({
            type: input.type,
            name: input.name,
            groupName: input.groupName,
        });
        if (input.type === txType) {
            setCategorySlug(created.slug);
        }
        showFlash('success', `Kategori "${created.name}" ditambahkan.`);
    };

    const handleUpdateCategory = async (clientUuid: string, input: { name: string; groupName: string }) => {
        const updated = await updateCategoryLocal(clientUuid, input);
        if (updated) {
            showFlash('success', `Kategori "${updated.name}" diperbarui.`);
        }
    };

    const handleRenameCategoryGroup = async (
        type: 'income' | 'expense',
        oldGroupName: string,
        newGroupName: string,
    ) => {
        const count = await renameCategoryGroupLocal(type, oldGroupName, newGroupName);
        if (count > 0) {
            showFlash('success', `Judul kelompok "${oldGroupName}" diubah menjadi "${newGroupName}".`);
        }
    };

    const handleDeleteCustomCategory = async (clientUuid: string, slug: string) => {
        await deleteCategoryLocal(clientUuid);
        if (categorySlug === slug) {
            const fallback = selectableCategories.find((c) => c.slug !== slug);
            if (fallback) setCategorySlug(fallback.slug);
        }
        showFlash('success', 'Kategori dihapus. Riwayat lama tetap tersimpan sebagai arsip.');
    };

    const closeTxForm = () => {
        setShowForm(false);
        setEditingTxUuid(null);
    };

    const openCreateTxForm = () => {
        setEditingTxUuid(null);
        setTxType('expense');
        const defaultCat = categories.find((c) => c.type === 'expense' && c.slug === 'pupuk') ?? categories.find((c) => c.type === 'expense');
        if (defaultCat) setCategorySlug(defaultCat.slug);
        setEstateUuid(estates[0]?.clientUuid ?? '');
        setAmountStr('');
        setTxDate(today);
        setDescription('');
        setShowForm(true);
    };

    const openEditTransaction = (tx: LocalTransaction) => {
        if (tx.harvestUuid) {
            const linkedHarvest = harvestMap.get(tx.harvestUuid);
            if (linkedHarvest) {
                setEditingHarvest({ record: linkedHarvest, fromLedger: true });
                return;
            }
        }
        setEditingTxUuid(tx.clientUuid);
        setTxType(tx.type);
        setCategorySlug(tx.categorySlug);
        setEstateUuid(tx.estateUuid ?? '');
        setAmountStr(formatIntegerInput(String(tx.amountIdr)));
        setTxDate(tx.transactionDate);
        setDescription(tx.description ?? '');
        setShowForm(true);
    };

    const handleSaveHarvestEdit = async (clientUuid: string, input: HarvestInput) => {
        await updateHarvestLocal(clientUuid, input);
        showFlash('success', 'Riwayat panen TBS & arus kas terkait berhasil diperbarui.');
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const amountIdr = parseIntegerInput(amountStr);
        if (!Number.isFinite(amountIdr) || amountIdr <= 0) return;

        if (editingTxUuid) {
            await updateTransactionLocal(editingTxUuid, {
                type: txType,
                categorySlug,
                estateUuid: estateUuid || null,
                amountIdr,
                transactionDate: txDate,
                description: description.trim() || null,
            });
            closeTxForm();
            showFlash('success', 'Transaksi kas berhasil diperbarui.');
            return;
        }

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
        closeTxForm();
        showFlash('success', 'Transaksi kas berhasil dicatat.');
    };

    useEffect(() => {
        if (!showForm || showCategoryManager) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setShowForm(false);
                setEditingTxUuid(null);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [showForm, showCategoryManager]);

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
                        onClick={openCreateTxForm}
                        className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold shrink-0 cursor-pointer"
                    >
                        <Plus className="h-4 w-4" />
                        <span>Catat Kas</span>
                    </button>
                </div>

                {/* Hero KPI Card + Income/Expense Split */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="animate-card-in stagger-1 glass-card-interactive lg:col-span-6 glass-card rounded-[28px] p-5 sm:p-6 bg-gradient-to-br from-palm-soft/45 via-white/20 to-lime-soft/45 dark:from-white/[0.05] dark:via-transparent dark:to-white/[0.02] space-y-3 min-w-0">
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

                {/* Catat / Edit Kas Pop-up Modal */}
                {showForm &&
                    createPortal(
                        <div
                            className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-sm"
                            onClick={closeTxForm}
                        >
                            <form
                                role="dialog"
                                aria-modal="true"
                                aria-labelledby="catat-kas-title"
                                onClick={(e) => e.stopPropagation()}
                                onSubmit={(e) => void handleSubmit(e)}
                                className="w-[calc(100vw-1.5rem)] sm:w-full max-w-2xl max-h-[90dvh] flex flex-col glass-card-strong rounded-3xl overflow-hidden animate-pop-in bg-white/95 dark:bg-[#171c26]/95 border border-line shadow-[0_24px_56px_-12px_rgba(4,6,12,0.58)]"
                            >
                                {/* Fixed Header */}
                                <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-4 pb-3 border-b border-line shrink-0">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-palm-soft text-palm shrink-0">
                                                {editingTxUuid ? <Pencil className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}
                                            </span>
                                            <h2 id="catat-kas-title" className="text-base sm:text-lg font-extrabold text-ink truncate">
                                                {editingTxUuid ? 'Edit Transaksi Kas' : 'Catat Kas'}
                                            </h2>
                                        </div>
                                        <p className="text-xs text-ink-muted mt-1">
                                            {editingTxUuid
                                                ? 'Perbarui nominal, kategori, tanggal, kebun, atau keterangan transaksi.'
                                                : 'Catat pemasukan atau pengeluaran operasional kebun.'}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={closeTxForm}
                                        aria-label="Tutup form transaksi kas"
                                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-muted/80 transition-colors shrink-0 cursor-pointer"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>

                                {/* Scrollable Form Body */}
                                <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <span className="text-xs font-semibold text-ink-muted">Jenis Transaksi</span>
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

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-1.5 min-w-0">
                                            <div className="flex items-center justify-between gap-2">
                                                <label htmlFor="tx_category" className="block text-xs font-semibold text-ink-muted">
                                                    Kategori
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowCategoryManager(true)}
                                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-palm hover:underline cursor-pointer"
                                                >
                                                    <SlidersHorizontal className="h-3 w-3" />
                                                    Kelola
                                                </button>
                                            </div>
                                            <CategoryPicker
                                                categories={selectableCategories}
                                                valueSlug={categorySlug}
                                                txType={txType}
                                                onSelect={setCategorySlug}
                                                onCreate={handleCreateCategory}
                                                onOpenManager={() => setShowCategoryManager(true)}
                                            />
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
                                                onChange={(e) => setAmountStr(formatIntegerInput(e.target.value))}
                                                placeholder="1.200.000"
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
                                            <GlassSelect
                                                id="tx_estate"
                                                value={estateUuid}
                                                onChange={setEstateUuid}
                                                options={[
                                                    { value: '', label: 'Umum (Semua Kebun)' },
                                                    ...estates.map((est) => ({ value: est.clientUuid, label: est.name })),
                                                ]}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5 min-w-0">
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
                                </div>

                                {/* Fixed Footer */}
                                <div className="px-4 sm:px-6 py-3.5 border-t border-line bg-surface-muted/30 dark:bg-white/[0.02] shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                                    <button
                                        type="button"
                                        onClick={closeTxForm}
                                        className="h-11 px-5 rounded-full text-sm font-semibold text-ink-muted hover:text-ink hover:bg-surface-muted/70 transition-colors cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        className="btn-primary-pill h-11 rounded-full px-6 text-sm font-bold shrink-0 cursor-pointer"
                                    >
                                        {editingTxUuid ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                                    </button>
                                </div>
                            </form>
                        </div>,
                        document.body,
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
                        <GlassSelect
                            value={filterEstate}
                            onChange={setFilterEstate}
                            options={[
                                { value: '', label: 'Semua Kebun' },
                                ...estates.map((est) => ({ value: est.clientUuid, label: est.name })),
                            ]}
                        />
                    </div>
                    <div className="space-y-1 min-w-[120px] flex-1">
                        <label className="block text-xs font-semibold text-ink-muted">Tipe Kas</label>
                        <GlassSelect<'all' | 'income' | 'expense'>
                            value={filterType}
                            onChange={setFilterType}
                            options={[
                                { value: 'all', label: 'Semua' },
                                { value: 'income', label: 'Pemasukan' },
                                { value: 'expense', label: 'Pengeluaran' },
                            ]}
                        />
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
                                    Simpan hasil panen dari Kalkulator atau klik &ldquo;Catat Kas&rdquo; di atas.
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
                                                        {cat?.deletedAt && (
                                                            <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                                                                Arsip
                                                            </span>
                                                        )}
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
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditTransaction(tx)}
                                                            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-palm-soft hover:text-palm transition-colors cursor-pointer"
                                                            title={tx.harvestUuid ? 'Edit panen terkait' : 'Edit transaksi'}
                                                            aria-label={tx.harvestUuid ? 'Edit panen terkait' : 'Edit transaksi'}
                                                        >
                                                            <Pencil className="h-4 w-4" strokeWidth={1.85} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setPendingDelete({
                                                                    kind: 'tx',
                                                                    clientUuid: tx.clientUuid,
                                                                    label: `${cat?.name ?? tx.categorySlug} (${formatIdr(tx.amountIdr)}) pada ${formatDateId(tx.transactionDate)}`,
                                                                })
                                                            }
                                                            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                                                            title="Hapus transaksi"
                                                            aria-label="Hapus transaksi"
                                                        >
                                                            <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                                                        </button>
                                                    </div>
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
                                                                    <div className="flex items-center gap-1.5">
                                                                        <span>{cat?.name ?? tx.categorySlug}</span>
                                                                        {cat?.deletedAt && (
                                                                            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                                                                                Arsip
                                                                            </span>
                                                                        )}
                                                                    </div>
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
                                                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                            <div className="inline-flex items-center justify-end gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditTransaction(tx)}
                                                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-palm-soft hover:text-palm transition-colors cursor-pointer"
                                                                    title={tx.harvestUuid ? 'Edit panen terkait' : 'Edit transaksi'}
                                                                    aria-label={tx.harvestUuid ? 'Edit panen terkait' : 'Edit transaksi'}
                                                                >
                                                                    <Pencil className="h-4 w-4" strokeWidth={1.85} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setPendingDelete({
                                                                            kind: 'tx',
                                                                            clientUuid: tx.clientUuid,
                                                                            label: `${cat?.name ?? tx.categorySlug} (${formatIdr(tx.amountIdr)}) pada ${formatDateId(tx.transactionDate)}`,
                                                                        })
                                                                    }
                                                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                                                                    title="Hapus transaksi"
                                                                    aria-label="Hapus transaksi"
                                                                >
                                                                    <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                                                                </button>
                                                            </div>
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
                                        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                                            <p
                                                className={`text-base font-extrabold font-num ${
                                                    h.netRevenueIdr < 0 ? 'text-danger' : 'text-palm'
                                                }`}
                                            >
                                                {formatIdr(h.netRevenueIdr)}
                                            </p>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => setEditingHarvest({ record: h, fromLedger: false })}
                                                    className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-palm-soft hover:text-palm transition-colors cursor-pointer"
                                                    title="Edit panen"
                                                    aria-label="Edit panen"
                                                >
                                                    <Pencil className="h-4 w-4" strokeWidth={1.85} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPendingDelete({
                                                            kind: 'harvest',
                                                            clientUuid: h.clientUuid,
                                                            label: `${formatDateId(h.harvestDate)} (${formatKg(h.netWeightKg)} · ${formatIdr(h.netRevenueIdr)})`,
                                                        })
                                                    }
                                                    className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                                                    title="Hapus panen"
                                                    aria-label="Hapus panen"
                                                >
                                                    <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                <EditHarvestModal
                    harvest={editingHarvest?.record ?? null}
                    estates={estates}
                    linkedLedgerNotice={editingHarvest?.fromLedger ?? false}
                    onClose={() => setEditingHarvest(null)}
                    onSave={handleSaveHarvestEdit}
                />

                <CategoryManagerModal
                    open={showCategoryManager}
                    initialType={txType}
                    categories={categories}
                    usageCountByKey={usageCountByKey}
                    onClose={() => setShowCategoryManager(false)}
                    onCreate={handleCreateFromModal}
                    onUpdate={handleUpdateCategory}
                    onRenameGroup={handleRenameCategoryGroup}
                    onDelete={handleDeleteCustomCategory}
                />

                <ConfirmDeleteModal
                    open={pendingDelete !== null}
                    title={pendingDelete?.kind === 'harvest' ? 'Hapus Catatan Panen?' : 'Hapus Transaksi Kas?'}
                    description={
                        pendingDelete?.kind === 'harvest'
                            ? `Catatan panen ${pendingDelete.label} beserta pemasukan & biaya terkait di Buku Kas akan dihapus.`
                            : `Transaksi ${pendingDelete?.label ?? ''} akan dihapus dari Buku Kas.`
                    }
                    onClose={() => setPendingDelete(null)}
                    onConfirm={async () => {
                        if (!pendingDelete) return;
                        if (pendingDelete.kind === 'harvest') {
                            await deleteHarvestLocal(pendingDelete.clientUuid);
                            showFlash('success', 'Catatan panen dihapus.');
                        } else {
                            await deleteTransactionLocal(pendingDelete.clientUuid);
                            showFlash('success', 'Transaksi kas dihapus.');
                        }
                    }}
                />
            </div>
    );
}
