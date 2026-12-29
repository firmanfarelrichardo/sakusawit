import { Check, ChevronDown, Plus, Search, SlidersHorizontal, Tag, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LocalCategory } from '@/db/localDb';

interface CategoryPickerProps {
    categories: LocalCategory[];
    valueSlug: string;
    txType: 'income' | 'expense';
    onSelect: (slug: string) => void;
    onCreate: (input: { name: string; groupName: string }) => Promise<void>;
    onOpenManager?: () => void;
}

const DEFAULT_GROUPS_BY_TYPE: Record<'income' | 'expense', string[]> = {
    expense: ['Perawatan Kebun', 'Biaya Panen', 'Operasional & Aset', 'Kategori Pribadi'],
    income: ['Pendapatan Kebun', 'Kategori Pribadi'],
};

export function CategoryPicker({
    categories,
    valueSlug,
    txType,
    onSelect,
    onCreate,
    onOpenManager,
}: CategoryPickerProps) {
    const [open, setOpen] = useState(false);
    const [visible, setVisible] = useState(false);
    const [query, setQuery] = useState('');
    const [activeGroupFilter, setActiveGroupFilter] = useState<string>('');
    const [creating, setCreating] = useState(false);
    const [newName, setNewName] = useState('');
    const [newGroup, setNewGroup] = useState('Kategori Pribadi');
    const [saving, setSaving] = useState(false);

    const availableGroups = useMemo(() => {
        const set = new Set<string>(DEFAULT_GROUPS_BY_TYPE[txType]);
        for (const cat of categories) {
            if (cat.groupName.trim()) {
                set.add(cat.groupName.trim());
            }
        }
        return Array.from(set);
    }, [categories, txType]);

    const groupTabs = useMemo(() => {
        const set = new Set<string>();
        for (const cat of categories) {
            set.add(cat.groupName.trim() || 'Lainnya');
        }
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [categories]);

    const selected = useMemo(
        () => categories.find((c) => c.slug === valueSlug) ?? categories[0] ?? null,
        [categories, valueSlug],
    );

    const grouped = useMemo(() => {
        const q = query.trim().toLowerCase();
        let filtered = categories;
        if (activeGroupFilter) {
            filtered = filtered.filter((c) => (c.groupName.trim() || 'Lainnya') === activeGroupFilter);
        }
        if (q) {
            filtered = filtered.filter(
                (c) => c.name.toLowerCase().includes(q) || c.groupName.toLowerCase().includes(q),
            );
        }

        const map = new Map<string, LocalCategory[]>();
        for (const cat of filtered) {
            const key = cat.groupName.trim() || 'Lainnya';
            const list = map.get(key) ?? [];
            list.push(cat);
            map.set(key, list);
        }

        return Array.from(map.entries()).sort(([groupA], [groupB]) => groupA.localeCompare(groupB));
    }, [categories, query, activeGroupFilter]);

    const closePicker = () => {
        setVisible(false);
        setCreating(false);
        window.setTimeout(() => {
            setOpen(false);
        }, 180);
    };

    useEffect(() => {
        if (!open) return;
        setQuery('');
        setActiveGroupFilter('');
        setCreating(false);
        const raf = window.requestAnimationFrame(() => setVisible(true));
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                closePicker();
            }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            window.cancelAnimationFrame(raf);
            document.removeEventListener('keydown', onKeyDown, true);
        };
    }, [open]);

    const handleSaveNew = async () => {
        const trimmed = newName.trim();
        if (trimmed.length < 2) return;
        setSaving(true);
        try {
            await onCreate({
                name: trimmed,
                groupName: newGroup.trim() || 'Kategori Pribadi',
            });
            setNewName('');
            closePicker();
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="relative min-w-0">
            {/* Trigger Button */}
            <button
                type="button"
                id="tx_category"
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen(true)}
                className="glass-input w-full min-h-[44px] rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-all duration-150 hover:border-palm/40 active:scale-[0.98]"
            >
                <div className="min-w-0 flex-1">
                    {selected ? (
                        <div className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold text-ink truncate leading-tight">
                                {selected.name}
                            </span>
                            <span className="text-[11px] font-medium text-ink-muted truncate leading-tight mt-0.5">
                                {selected.groupName}
                            </span>
                        </div>
                    ) : (
                        <span className="text-sm text-ink-muted">Pilih kategori</span>
                    )}
                </div>
                <ChevronDown
                    className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-200 ${
                        open ? 'rotate-180' : ''
                    }`}
                />
            </button>

            {/* Responsive Bottom Sheet (Mobile) / Centered Modal (Tablet & Desktop) */}
            {open &&
                createPortal(
                    <div
                        className={`fixed inset-0 z-[85] flex items-end sm:items-center justify-center sm:p-4 bg-black/45 backdrop-blur-sm transition-opacity duration-200 ${
                            visible ? 'opacity-100' : 'opacity-0'
                        }`}
                        onClick={closePicker}
                    >
                        <div
                            role="dialog"
                            aria-modal="true"
                            aria-label="Pilih Kategori"
                            onClick={(e) => e.stopPropagation()}
                            className={`w-full sm:max-w-lg max-h-[85dvh] sm:max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-line bg-white/98 dark:bg-[#171c26]/98 backdrop-blur-2xl shadow-[0_24px_56px_-12px_rgba(4,6,12,0.58)] overflow-hidden transition-all duration-200 ease-out ${
                                visible
                                    ? 'opacity-100 translate-y-0 sm:scale-100'
                                    : 'opacity-0 translate-y-6 sm:translate-y-3 sm:scale-[0.97]'
                            }`}
                        >
                            {/* Fixed Header + Search + Group Filter Pills */}
                            <div className="px-4 pt-4 pb-3 border-b border-line space-y-2.5 shrink-0">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-palm-soft text-palm shrink-0">
                                            <Tag className="h-3.5 w-3.5" />
                                        </span>
                                        <span className="text-sm sm:text-base font-extrabold text-ink truncate">
                                            Pilih Kategori {txType === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={closePicker}
                                        aria-label="Tutup pilihan kategori"
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-muted/80 active:scale-95 transition-all cursor-pointer shrink-0"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>

                                <div className="relative flex items-center">
                                    <Search className="h-4 w-4 text-ink-muted absolute left-3 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder="Cari nama atau kelompok kategori..."
                                        className="w-full h-10 rounded-xl bg-surface-muted/70 dark:bg-white/5 pl-9 pr-9 text-xs sm:text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-palm/30"
                                    />
                                    {query && (
                                        <button
                                            type="button"
                                            onClick={() => setQuery('')}
                                            aria-label="Hapus pencarian"
                                            className="absolute right-2.5 text-ink-muted hover:text-ink cursor-pointer"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>

                                {groupTabs.length > 1 && (
                                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                        <button
                                            type="button"
                                            onClick={() => setActiveGroupFilter('')}
                                            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                                activeGroupFilter === ''
                                                    ? 'bg-palm text-white dark:text-[#0B2417]'
                                                    : 'bg-surface-muted dark:bg-white/10 text-ink-muted hover:text-ink'
                                            }`}
                                        >
                                            Semua
                                        </button>
                                        {groupTabs.map((grp) => (
                                            <button
                                                key={grp}
                                                type="button"
                                                onClick={() =>
                                                    setActiveGroupFilter((prev) => (prev === grp ? '' : grp))
                                                }
                                                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                                    activeGroupFilter === grp
                                                        ? 'bg-palm text-white dark:text-[#0B2417]'
                                                        : 'bg-surface-muted dark:bg-white/10 text-ink-muted hover:text-ink'
                                                }`}
                                            >
                                                {grp}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Spacious Scrollable Category List */}
                            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4">
                                {grouped.length === 0 ? (
                                    <div className="py-8 px-3 text-center space-y-2.5">
                                        <p className="text-xs sm:text-sm text-ink-muted">
                                            Kategori {query ? `"${query}" ` : ''}tidak ditemukan.
                                        </p>
                                        {query.trim().length >= 2 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setNewName(query.trim());
                                                    setCreating(true);
                                                }}
                                                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-palm-soft px-4 text-xs font-bold text-palm hover:opacity-90 cursor-pointer"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Buat &ldquo;{query.trim()}&rdquo;
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    grouped.map(([groupName, items], groupIdx) => (
                                        <div
                                            key={groupName}
                                            style={{ animationDelay: `${Math.min(groupIdx * 30, 120)}ms` }}
                                            className="animate-card-in space-y-1.5"
                                        >
                                            <p className="px-2 text-[10px] font-bold uppercase tracking-[0.08em] text-ink-muted">
                                                {groupName}
                                            </p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                {items.map((cat) => {
                                                    const isSelected = cat.slug === selected?.slug;
                                                    return (
                                                        <button
                                                            key={cat.clientUuid}
                                                            type="button"
                                                            onClick={() => {
                                                                onSelect(cat.slug);
                                                                closePicker();
                                                            }}
                                                            className={`min-h-[44px] w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-all duration-150 active:scale-[0.97] cursor-pointer border ${
                                                                isSelected
                                                                    ? 'bg-palm-soft/85 text-palm border-palm/35 dark:bg-white/12 dark:text-ink dark:border-white/20'
                                                                    : 'bg-surface/60 dark:bg-white/[0.03] text-ink border-line/60 hover:bg-surface-muted/80 dark:hover:bg-white/10'
                                                            }`}
                                                        >
                                                            <span className="truncate text-xs sm:text-sm font-semibold min-w-0">
                                                                {cat.name}
                                                            </span>
                                                            {isSelected && (
                                                                <Check
                                                                    className="h-4 w-4 text-palm shrink-0"
                                                                    strokeWidth={2.4}
                                                                />
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Fixed Footer: Quick Add or Open Manager */}
                            <div className="border-t border-line bg-surface-muted/40 dark:bg-white/[0.03] p-3 shrink-0">
                                {!creating ? (
                                    <div className="flex flex-col sm:flex-row gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setCreating(true)}
                                            className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-palm/40 bg-palm-soft/40 dark:bg-palm/10 px-3 text-xs font-bold text-palm hover:bg-palm-soft/75 transition-colors cursor-pointer"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Tambah Kategori Baru
                                        </button>
                                        {onOpenManager && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    closePicker();
                                                    onOpenManager();
                                                }}
                                                className="sm:w-auto h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface-muted/80 dark:bg-white/10 px-4 text-xs font-semibold text-ink-muted hover:text-ink active:scale-[0.98] transition-all cursor-pointer"
                                            >
                                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                                Kelola Kategori
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                                                <Tag className="h-3.5 w-3.5 text-palm" />
                                                Kategori Baru
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setCreating(false)}
                                                className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                                            >
                                                Batal
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            <input
                                                type="text"
                                                value={newName}
                                                onChange={(e) => setNewName(e.target.value)}
                                                placeholder="Nama kategori (mis. Bibit Sisipan)"
                                                className="w-full h-10 rounded-xl border border-line bg-surface dark:bg-white/5 px-3 text-xs font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-palm/30"
                                            />
                                            <input
                                                type="text"
                                                value={newGroup}
                                                onChange={(e) => setNewGroup(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        void handleSaveNew();
                                                    }
                                                }}
                                                placeholder={`Judul kelompok ${txType === 'expense' ? 'pengeluaran' : 'pemasukan'}`}
                                                className="w-full h-10 rounded-xl border border-line bg-surface dark:bg-white/5 px-3 text-xs font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-palm/30"
                                            />
                                        </div>

                                        <div className="flex flex-wrap gap-1.5">
                                            {availableGroups.map((grp) => (
                                                <button
                                                    key={grp}
                                                    type="button"
                                                    onClick={() => setNewGroup(grp)}
                                                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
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
                                            disabled={saving || newName.trim().length < 2}
                                            onClick={() => void handleSaveNew()}
                                            className="btn-primary-pill w-full h-10 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                                        >
                                            {saving ? 'Menyimpan...' : 'Simpan & Pilih Kategori'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body,
                )}
        </div>
    );
}
