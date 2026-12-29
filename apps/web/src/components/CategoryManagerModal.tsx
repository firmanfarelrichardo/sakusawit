import { Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LocalCategory } from '@/db/localDb';

export interface CategoryManagerModalProps {
    open: boolean;
    initialType: 'income' | 'expense';
    categories: LocalCategory[];
    usageCountByKey: Map<string, number>;
    onClose: () => void;
    onCreate: (input: { type: 'income' | 'expense'; name: string; groupName: string }) => Promise<void>;
    onUpdate: (clientUuid: string, input: { name: string; groupName: string }) => Promise<void>;
    onRenameGroup: (type: 'income' | 'expense', oldGroupName: string, newGroupName: string) => Promise<void>;
    onDelete: (clientUuid: string, slug: string) => Promise<void>;
}

const DEFAULT_GROUPS_BY_TYPE: Record<'income' | 'expense', string[]> = {
    expense: ['Perawatan Kebun', 'Biaya Panen', 'Operasional & Aset', 'Kategori Pribadi'],
    income: ['Pendapatan Kebun', 'Kategori Pribadi'],
};

export function CategoryManagerModal({
    open,
    initialType,
    categories,
    usageCountByKey,
    onClose,
    onCreate,
    onUpdate,
    onRenameGroup,
    onDelete,
}: CategoryManagerModalProps) {
    const [activeType, setActiveType] = useState<'income' | 'expense'>(initialType);
    const [query, setQuery] = useState('');
    const [showCreate, setShowCreate] = useState(false);
    const [newName, setNewName] = useState('');
    const [newGroup, setNewGroup] = useState('Kategori Pribadi');

    const [editingUuid, setEditingUuid] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const [editGroup, setEditGroup] = useState('Kategori Pribadi');

    const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null);
    const [editGroupValue, setEditGroupValue] = useState('');

    const [confirmDeleteUuid, setConfirmDeleteUuid] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setActiveType(initialType);
        setQuery('');
        setShowCreate(false);
        setNewName('');
        setNewGroup(initialType === 'expense' ? 'Kategori Pribadi' : 'Pendapatan Kebun');
        setEditingUuid(null);
        setEditingGroupKey(null);
        setConfirmDeleteUuid(null);
        setErrorMsg(null);
    }, [open, initialType]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !busy) {
                event.stopPropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
    }, [open, busy, onClose]);

    const availableGroups = useMemo(() => {
        const set = new Set<string>(DEFAULT_GROUPS_BY_TYPE[activeType]);
        for (const cat of categories) {
            if (cat.type === activeType && cat.groupName.trim()) {
                set.add(cat.groupName.trim());
            }
        }
        return Array.from(set);
    }, [categories, activeType]);

    const groupedCategories = useMemo(() => {
        const q = query.trim().toLowerCase();
        const byType = categories.filter((c) => c.type === activeType);
        const filtered = q
            ? byType.filter((c) => c.name.toLowerCase().includes(q) || c.groupName.toLowerCase().includes(q))
            : byType;

        const map = new Map<string, LocalCategory[]>();
        for (const cat of filtered) {
            const key = cat.groupName.trim() || 'Lainnya';
            const list = map.get(key) ?? [];
            list.push(cat);
            map.set(key, list);
        }

        return Array.from(map.entries())
            .map(([groupName, items]) => [
                groupName,
                [...items].sort(
                    (a, b) => Number(a.isSystemDefault) - Number(b.isSystemDefault) || a.name.localeCompare(b.name),
                ),
            ] as const)
            .sort(([groupA], [groupB]) => groupA.localeCompare(groupB));
    }, [categories, activeType, query]);

    if (!open) return null;

    const handleTypeChange = (next: 'income' | 'expense') => {
        setActiveType(next);
        setNewGroup(next === 'expense' ? 'Kategori Pribadi' : 'Pendapatan Kebun');
        setEditingUuid(null);
        setEditingGroupKey(null);
        setConfirmDeleteUuid(null);
        setErrorMsg(null);
    };

    const handleCreateSubmit = async () => {
        const trimmedName = newName.trim();
        const trimmedGroup = newGroup.trim() || 'Kategori Pribadi';
        if (trimmedName.length < 2) {
            setErrorMsg('Nama kategori minimal 2 karakter.');
            return;
        }
        if (trimmedGroup.length < 2) {
            setErrorMsg('Judul kelompok minimal 2 karakter.');
            return;
        }
        setBusy(true);
        setErrorMsg(null);
        try {
            await onCreate({
                type: activeType,
                name: trimmedName,
                groupName: trimmedGroup,
            });
            setNewName('');
            setShowCreate(false);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah kategori.');
        } finally {
            setBusy(false);
        }
    };

    const startEdit = (cat: LocalCategory) => {
        setConfirmDeleteUuid(null);
        setEditingGroupKey(null);
        setShowCreate(false);
        setEditingUuid(cat.clientUuid);
        setEditName(cat.name);
        setEditGroup(cat.groupName || 'Kategori Pribadi');
        setErrorMsg(null);
    };

    const handleUpdateSubmit = async (clientUuid: string) => {
        const trimmedName = editName.trim();
        const trimmedGroup = editGroup.trim() || 'Kategori Pribadi';
        if (trimmedName.length < 2) {
            setErrorMsg('Nama kategori minimal 2 karakter.');
            return;
        }
        if (trimmedGroup.length < 2) {
            setErrorMsg('Judul kelompok minimal 2 karakter.');
            return;
        }
        setBusy(true);
        setErrorMsg(null);
        try {
            await onUpdate(clientUuid, {
                name: trimmedName,
                groupName: trimmedGroup,
            });
            setEditingUuid(null);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui kategori.');
        } finally {
            setBusy(false);
        }
    };

    const handleRenameGroupSubmit = async (oldGroupName: string) => {
        const trimmedNew = editGroupValue.trim();
        if (trimmedNew.length < 2) {
            setErrorMsg('Judul kelompok minimal 2 karakter.');
            return;
        }
        setBusy(true);
        setErrorMsg(null);
        try {
            await onRenameGroup(activeType, oldGroupName, trimmedNew);
            setEditingGroupKey(null);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah judul kelompok.');
        } finally {
            setBusy(false);
        }
    };

    const handleConfirmDelete = async (cat: LocalCategory) => {
        setBusy(true);
        setErrorMsg(null);
        try {
            await onDelete(cat.clientUuid, cat.slug);
            setConfirmDeleteUuid(null);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus kategori.');
        } finally {
            setBusy(false);
        }
    };

    const typeLabel = activeType === 'expense' ? 'Pengeluaran' : 'Pemasukan';

    return createPortal(
        <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-sm"
            onClick={() => {
                if (!busy) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="category-manager-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[90dvh] flex flex-col glass-card-strong rounded-3xl overflow-hidden animate-pop-in bg-white/95 dark:bg-[#171c26]/95 border border-line shadow-[0_24px_56px_-12px_rgba(4,6,12,0.58)]"
            >
                {/* Fixed Header */}
                <div className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-line shrink-0">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-palm-soft text-palm shrink-0">
                                <Tag className="h-4 w-4" />
                            </span>
                            <h2 id="category-manager-title" className="text-base sm:text-lg font-extrabold text-ink truncate">
                                Kelola Kategori
                            </h2>
                        </div>
                        <p className="text-xs text-ink-muted mt-1">
                            Edit nama kategori, judul kelompok, atau tambah kategori {typeLabel.toLowerCase()} baru.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        aria-label="Tutup kelola kategori"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-muted/80 transition-colors shrink-0 cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Fixed Controls: Type Tabs + Search + Add */}
                <div className="px-4 sm:px-5 py-3 border-b border-line space-y-3 shrink-0 bg-surface-muted/30 dark:bg-white/[0.02]">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="inline-flex glass-inset rounded-full p-1">
                            <button
                                type="button"
                                onClick={() => handleTypeChange('expense')}
                                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                    activeType === 'expense'
                                        ? 'bg-danger text-white shadow-sm'
                                        : 'text-ink-muted hover:text-ink'
                                }`}
                            >
                                Pengeluaran
                            </button>
                            <button
                                type="button"
                                onClick={() => handleTypeChange('income')}
                                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                    activeType === 'income'
                                        ? 'bg-palm text-white dark:text-[#0B2417] shadow-sm'
                                        : 'text-ink-muted hover:text-ink'
                                }`}
                            >
                                Pemasukan
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setShowCreate((v) => !v);
                                setEditingUuid(null);
                                setEditingGroupKey(null);
                                setConfirmDeleteUuid(null);
                                setErrorMsg(null);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-palm-soft px-3.5 text-xs font-bold text-palm hover:opacity-90 transition-opacity cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Kategori Baru
                        </button>
                    </div>

                    {showCreate && (
                        <div className="rounded-2xl border border-palm/30 bg-palm-soft/30 dark:bg-palm/10 p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-ink">
                                    Tambah Kategori {typeLabel}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowCreate(false);
                                        setErrorMsg(null);
                                    }}
                                    className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                                >
                                    Batal
                                </button>
                            </div>
                            <div className="space-y-2">
                                <input
                                    type="text"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    placeholder={`Nama kategori ${typeLabel.toLowerCase()} (mis. Bibit Sisipan)`}
                                    className="glass-input w-full h-10 rounded-xl px-3 text-xs sm:text-sm font-medium text-ink"
                                />
                                <input
                                    type="text"
                                    value={newGroup}
                                    onChange={(e) => setNewGroup(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            void handleCreateSubmit();
                                        }
                                    }}
                                    placeholder={`Judul kelompok ${typeLabel.toLowerCase()} (mis. Perawatan Kebun)`}
                                    className="glass-input w-full h-10 rounded-xl px-3 text-xs sm:text-sm font-medium text-ink"
                                />
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {availableGroups.map((grp) => (
                                    <button
                                        key={grp}
                                        type="button"
                                        onClick={() => setNewGroup(grp)}
                                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                            newGroup === grp
                                                ? 'bg-palm text-white dark:text-[#0B2417]'
                                                : 'bg-surface-muted dark:bg-white/10 text-ink-muted hover:text-ink'
                                        }`}
                                    >
                                        {grp}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                disabled={busy || newName.trim().length < 2}
                                onClick={() => void handleCreateSubmit()}
                                className="btn-primary-pill w-full h-9 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                                {busy ? 'Menyimpan...' : 'Simpan Kategori'}
                            </button>
                        </div>
                    )}

                    <div className="relative flex items-center">
                        <Search className="h-3.5 w-3.5 text-ink-muted absolute left-3 pointer-events-none" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Cari kategori atau judul kelompok..."
                            className="w-full h-9 rounded-xl bg-surface-muted/80 dark:bg-white/5 pl-8 pr-8 text-xs font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-palm/30"
                        />
                        {query && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                aria-label="Hapus pencarian"
                                className="absolute right-2.5 text-ink-muted hover:text-ink cursor-pointer"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>

                    {errorMsg && (
                        <div className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
                            {errorMsg}
                        </div>
                    )}
                </div>

                {/* Scrollable Body: All Categories Grouped by Group Name */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5">
                    {groupedCategories.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-line p-6 text-center space-y-2">
                            <p className="text-xs text-ink-muted">
                                {query.trim()
                                    ? `Tidak ada kategori cocok dengan "${query}".`
                                    : `Belum ada kategori ${typeLabel.toLowerCase()}.`}
                            </p>
                            {!showCreate && (
                                <button
                                    type="button"
                                    onClick={() => setShowCreate(true)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-palm-soft px-3.5 text-xs font-bold text-palm hover:opacity-90 cursor-pointer"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Tambah Kategori Baru
                                </button>
                            )}
                        </div>
                    ) : (
                        groupedCategories.map(([groupName, items]) => {
                            const isEditingGroup = editingGroupKey === groupName;
                            return (
                                <section key={groupName} className="space-y-2">
                                    {/* Group Header with inline Rename */}
                                    {isEditingGroup ? (
                                        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-palm-soft/35 dark:bg-palm/10 p-2">
                                            <input
                                                type="text"
                                                value={editGroupValue}
                                                onChange={(e) => setEditGroupValue(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        void handleRenameGroupSubmit(groupName);
                                                    }
                                                }}
                                                placeholder="Judul kelompok baru"
                                                className="glass-input flex-1 min-w-[140px] h-9 rounded-lg px-2.5 text-xs font-bold text-ink"
                                            />
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => {
                                                        setEditingGroupKey(null);
                                                        setErrorMsg(null);
                                                    }}
                                                    className="h-8 px-2.5 rounded-lg text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                                                >
                                                    Batal
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busy || editGroupValue.trim().length < 2}
                                                    onClick={() => void handleRenameGroupSubmit(groupName)}
                                                    className="btn-primary-pill h-8 px-3 rounded-lg text-xs font-bold disabled:opacity-50 cursor-pointer"
                                                >
                                                    Simpan
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-between gap-2 px-1">
                                            <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted truncate">
                                                {groupName} ({items.length})
                                            </h3>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingUuid(null);
                                                    setConfirmDeleteUuid(null);
                                                    setShowCreate(false);
                                                    setEditingGroupKey(groupName);
                                                    setEditGroupValue(groupName);
                                                    setErrorMsg(null);
                                                }}
                                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-ink-muted hover:text-palm hover:bg-palm-soft/60 transition-colors shrink-0 cursor-pointer"
                                            >
                                                <Pencil className="h-3 w-3" />
                                                Ubah Judul
                                            </button>
                                        </div>
                                    )}

                                    {/* Categories inside this group */}
                                    <div className="space-y-2">
                                        {items.map((cat) => {
                                            const usageCount = usageCountByKey.get(`${cat.type}:${cat.slug}`) ?? 0;
                                            const isEditing = editingUuid === cat.clientUuid;
                                            const isConfirmDelete = confirmDeleteUuid === cat.clientUuid;

                                            return (
                                                <div
                                                    key={cat.clientUuid}
                                                    className="rounded-2xl border border-line bg-surface/80 dark:bg-white/[0.03] p-3 space-y-2.5"
                                                >
                                                    {isEditing ? (
                                                        <div className="space-y-2.5">
                                                            <div className="space-y-2">
                                                                <label className="block text-[11px] font-semibold text-ink-muted">
                                                                    Nama Kategori
                                                                    <input
                                                                        type="text"
                                                                        value={editName}
                                                                        onChange={(e) => setEditName(e.target.value)}
                                                                        placeholder="Nama kategori"
                                                                        className="mt-1 glass-input w-full h-10 rounded-xl px-3 text-xs sm:text-sm font-semibold text-ink"
                                                                    />
                                                                </label>
                                                                <label className="block text-[11px] font-semibold text-ink-muted">
                                                                    Judul Kelompok ({typeLabel})
                                                                    <input
                                                                        type="text"
                                                                        value={editGroup}
                                                                        onChange={(e) => setEditGroup(e.target.value)}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Enter') {
                                                                                e.preventDefault();
                                                                                void handleUpdateSubmit(cat.clientUuid);
                                                                            }
                                                                        }}
                                                                        placeholder="Judul kelompok"
                                                                        className="mt-1 glass-input w-full h-10 rounded-xl px-3 text-xs sm:text-sm font-semibold text-ink"
                                                                    />
                                                                </label>
                                                            </div>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {availableGroups.map((grp) => (
                                                                    <button
                                                                        key={grp}
                                                                        type="button"
                                                                        onClick={() => setEditGroup(grp)}
                                                                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                                                            editGroup === grp
                                                                                ? 'bg-palm text-white dark:text-[#0B2417]'
                                                                                : 'bg-surface-muted dark:bg-white/10 text-ink-muted hover:text-ink'
                                                                        }`}
                                                                    >
                                                                        {grp}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                            <div className="flex items-center justify-end gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => {
                                                                        setEditingUuid(null);
                                                                        setErrorMsg(null);
                                                                    }}
                                                                    className="h-9 px-3 rounded-xl text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface-muted/70 cursor-pointer"
                                                                >
                                                                    Batal
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={busy || editName.trim().length < 2}
                                                                    onClick={() => void handleUpdateSubmit(cat.clientUuid)}
                                                                    className="btn-primary-pill h-9 px-4 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    {busy ? 'Menyimpan...' : 'Simpan'}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center justify-between gap-2 min-w-0">
                                                            <div className="min-w-0 flex-1">
                                                                <p className="text-sm font-bold text-ink truncate">
                                                                    {cat.name}
                                                                </p>
                                                                {usageCount > 0 && (
                                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                                        <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber-earth">
                                                                            {usageCount} transaksi
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => startEdit(cat)}
                                                                    aria-label={`Edit kategori ${cat.name}`}
                                                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:text-palm hover:bg-palm-soft/70 transition-colors cursor-pointer"
                                                                >
                                                                    <Pencil className="h-3.5 w-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setEditingUuid(null);
                                                                        setEditingGroupKey(null);
                                                                        setConfirmDeleteUuid(
                                                                            isConfirmDelete ? null : cat.clientUuid,
                                                                        );
                                                                        setErrorMsg(null);
                                                                    }}
                                                                    aria-label={`Hapus kategori ${cat.name}`}
                                                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {isConfirmDelete && (
                                                        <div className="rounded-xl bg-danger-soft/70 border border-danger/25 p-3 space-y-2">
                                                            <p className="text-xs font-bold text-danger">
                                                                Hapus kategori &ldquo;{cat.name}&rdquo;?
                                                            </p>
                                                            <p className="text-[11px] text-ink-muted leading-relaxed">
                                                                {usageCount > 0
                                                                    ? `${usageCount} transaksi lama tetap menyimpan label "${cat.name}" sebagai arsip.`
                                                                    : 'Kategori ini belum dipakai transaksi dan akan dihapus dari pilihan.'}
                                                            </p>
                                                            <div className="flex items-center justify-end gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => setConfirmDeleteUuid(null)}
                                                                    className="h-8 px-3 rounded-lg text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                                                                >
                                                                    Batal
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => void handleConfirmDelete(cat)}
                                                                    className="h-8 px-3.5 rounded-lg bg-danger text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    {busy ? 'Menghapus...' : 'Ya, Hapus'}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
}
