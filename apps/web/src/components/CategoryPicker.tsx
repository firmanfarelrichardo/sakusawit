import { Check, ChevronDown, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LocalCategory } from '@/db/localDb';

interface CategoryPickerProps {
    categories: LocalCategory[];
    valueSlug: string;
    txType: 'income' | 'expense';
    onSelect: (slug: string) => void;
    onCreate: (input: { name: string; groupName: string }) => Promise<void>;
    onDelete: (clientUuid: string, slug: string) => Promise<void>;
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
    onDelete,
}: CategoryPickerProps) {
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
        top: 0,
        left: 0,
        width: 320,
    });
    const [query, setQuery] = useState('');
    const [creating, setCreating] = useState(false);
    const [newName, setNewName] = useState('');
    const [newGroup, setNewGroup] = useState('Kategori Pribadi');
    const [saving, setSaving] = useState(false);

    const updatePosition = useCallback(() => {
        const el = triggerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const panelWidth = Math.min(Math.max(rect.width, 320), window.innerWidth - 24);
        const left = Math.min(Math.max(12, rect.left), window.innerWidth - panelWidth - 12);
        const spaceBelow = window.innerHeight - rect.bottom - 16;
        const estimatedHeight = 360;
        const top =
            spaceBelow < 240 && rect.top > estimatedHeight
                ? Math.max(12, rect.top - estimatedHeight - 8)
                : rect.bottom + 8;
        setCoords({ top, left, width: panelWidth });
    }, []);

    const selected = useMemo(
        () => categories.find((c) => c.slug === valueSlug) ?? categories[0] ?? null,
        [categories, valueSlug],
    );

    const grouped = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filtered = q
            ? categories.filter(
                  (c) => c.name.toLowerCase().includes(q) || c.groupName.toLowerCase().includes(q),
              )
            : categories;

        const map = new Map<string, LocalCategory[]>();
        for (const cat of filtered) {
            const key = cat.groupName || 'Lainnya';
            const list = map.get(key) ?? [];
            list.push(cat);
            map.set(key, list);
        }

        // Put custom groups first if they contain user categories, then alphabetical
        return Array.from(map.entries()).sort(([groupA, listA], [groupB, listB]) => {
            const aHasCustom = listA.some((c) => !c.isSystemDefault);
            const bHasCustom = listB.some((c) => !c.isSystemDefault);
            if (aHasCustom !== bHasCustom) return aHasCustom ? -1 : 1;
            return groupA.localeCompare(groupB);
        });
    }, [categories, query]);

    useEffect(() => {
        if (!open) return;
        updatePosition();
        const onPointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                triggerRef.current &&
                !triggerRef.current.contains(target) &&
                panelRef.current &&
                !panelRef.current.contains(target)
            ) {
                setOpen(false);
                setCreating(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                setCreating(false);
            }
        };
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open, updatePosition]);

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
            setCreating(false);
            setOpen(false);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="relative min-w-0">
            {/* Trigger Button */}
            <button
                ref={triggerRef}
                type="button"
                id="tx_category"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => {
                    updatePosition();
                    setOpen((v) => !v);
                }}
                className="glass-input w-full min-h-[44px] rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
                <div className="min-w-0 flex-1">
                    {selected ? (
                        <div className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold text-ink truncate leading-tight">
                                {selected.name}
                            </span>
                            <span className="text-[11px] font-medium text-ink-muted truncate leading-tight mt-0.5">
                                {selected.groupName}
                                {!selected.isSystemDefault ? ' · Pribadi' : ''}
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

            {/* Floating Glass Dropdown Panel rendered in document.body to escape backdrop-filter stacking contexts */}
            {open &&
                createPortal(
                    <div
                        ref={panelRef}
                        role="listbox"
                        style={{
                            position: 'fixed',
                            top: `${coords.top}px`,
                            left: `${coords.left}px`,
                            width: `${coords.width}px`,
                        }}
                        className="animate-pop-in z-[80] rounded-2xl border border-line bg-white/98 dark:bg-[#101c16]/98 backdrop-blur-2xl shadow-[0_24px_56px_-12px_rgba(12,32,22,0.34)] overflow-hidden"
                    >
                    {/* Search Bar */}
                    <div className="p-2.5 border-b border-line">
                        <div className="relative flex items-center">
                            <Search className="h-3.5 w-3.5 text-ink-muted absolute left-3 pointer-events-none" />
                            <input
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Cari kategori..."
                                className="w-full h-9 rounded-xl bg-surface-muted/70 dark:bg-white/5 pl-8 pr-8 text-xs font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-palm/30"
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
                    </div>

                    {/* Grouped Category List */}
                    <div className="max-h-64 overflow-y-auto p-2 space-y-3">
                        {grouped.length === 0 ? (
                            <div className="py-6 px-3 text-center space-y-2">
                                <p className="text-xs text-ink-muted">
                                    Kategori &ldquo;{query}&rdquo; tidak ditemukan.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setNewName(query.trim());
                                        setCreating(true);
                                    }}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-palm-soft px-3.5 text-xs font-bold text-palm hover:opacity-90 cursor-pointer"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Buat &ldquo;{query.trim()}&rdquo;
                                </button>
                            </div>
                        ) : (
                            grouped.map(([groupName, items]) => (
                                <div key={groupName} className="space-y-1">
                                    <p className="px-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-ink-muted">
                                        {groupName}
                                    </p>
                                    <div className="space-y-0.5">
                                        {items.map((cat) => {
                                            const isSelected = cat.slug === selected?.slug;
                                            return (
                                                <div
                                                    key={cat.clientUuid}
                                                    className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition-colors ${
                                                        isSelected
                                                            ? 'bg-palm-soft/80 dark:bg-palm/20 text-palm'
                                                            : 'text-ink hover:bg-surface-muted/80 dark:hover:bg-white/5'
                                                    }`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            onSelect(cat.slug);
                                                            setOpen(false);
                                                            setCreating(false);
                                                        }}
                                                        className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                                                    >
                                                        <span className="truncate text-xs sm:text-sm font-semibold">
                                                            {cat.name}
                                                        </span>
                                                        {!cat.isSystemDefault && (
                                                            <span className="shrink-0 rounded-full bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber-earth">
                                                                Pribadi
                                                            </span>
                                                        )}
                                                    </button>

                                                    <div className="flex items-center gap-1 shrink-0">
                                                        {isSelected && (
                                                            <Check className="h-4 w-4 text-palm shrink-0" strokeWidth={2.4} />
                                                        )}
                                                        {!cat.isSystemDefault && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    void onDelete(cat.clientUuid, cat.slug);
                                                                }}
                                                                aria-label={`Hapus kategori ${cat.name}`}
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Footer: Inline Custom Category Creator */}
                    <div className="border-t border-line bg-surface-muted/40 dark:bg-white/[0.03] p-2.5">
                        {!creating ? (
                            <button
                                type="button"
                                onClick={() => setCreating(true)}
                                className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-palm/40 bg-palm-soft/40 dark:bg-palm/10 px-3 text-xs font-bold text-palm hover:bg-palm-soft/75 transition-colors cursor-pointer"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Tambah Kategori {txType === 'expense' ? 'Pengeluaran' : 'Pemasukan'} Sendiri
                            </button>
                        ) : (
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink">
                                        <Tag className="h-3.5 w-3.5 text-palm" />
                                        Kategori Baru
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setCreating(false)}
                                        className="text-[11px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                </div>

                                <input
                                    type="text"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            void handleSaveNew();
                                        }
                                    }}
                                    placeholder="Nama kategori (mis. Bibit Sisipan)"
                                    className="w-full h-9 rounded-xl border border-line bg-surface dark:bg-white/5 px-3 text-xs font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-palm/30"
                                />

                                <div className="flex flex-wrap gap-1.5">
                                    {DEFAULT_GROUPS_BY_TYPE[txType].map((grp) => (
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
                                    className="btn-primary-pill w-full h-9 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                                >
                                    {saving ? 'Menyimpan...' : 'Simpan & Pilih Kategori'}
                                </button>
                            </div>
                        )}
                    </div>
                </div>,
                    document.body,
                )}
        </div>
    );
}
