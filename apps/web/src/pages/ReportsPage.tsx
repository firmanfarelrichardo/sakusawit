import { formatDateId, formatIdr, formatKg, formatNumberId, todayIsoDate } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDownRight, ArrowUpRight, Download, Pencil, Plus, Printer, Trash2, TrendingUp, X } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { GlassSelect } from '@/components/GlassSelect';
import { useAuth } from '@/context/AuthContext';
import { localDb } from '@/db/localDb';
import {
    buildLocalCsv,
    computeLocalFinancialReport,
    createPriceReferenceLocal,
    deletePriceReferenceLocal,
    updatePriceReferenceLocal,
} from '@/db/localRepo';
import { formatIntegerInput, parseIntegerInput } from '@/lib/numberInput';

type ChartPeriod = 'today' | 'weekly' | 'monthly' | 'yearly';

const PERIOD_OPTIONS: Array<{ value: ChartPeriod; label: string }> = [
    { value: 'today', label: 'Hari Ini' },
    { value: 'weekly', label: 'Mingguan' },
    { value: 'monthly', label: 'Bulanan' },
    { value: 'yearly', label: 'Tahunan' },
];

const INCOME_PIE_COLORS = [
    '#2e9960',
    '#38bdf8',
    '#f59e0b',
    '#a78bfa',
    '#f472b6',
    '#14b8a6',
    '#fb923c',
    '#84cc16',
];

const EXPENSE_PIE_COLORS = [
    '#e69262',
    '#dc6e5e',
    '#6ea0e8',
    '#d9b64c',
    '#a78bfa',
    '#f472b6',
    '#38bdf8',
    '#fb7185',
    '#fbbf24',
    '#c084fc',
];

type CompositionItem = {
    categorySlug: string;
    categoryName: string;
    amountIdr: number;
    sharePercent: number;
};

function buildCompositionItems(
    bySlug: Map<string, number>,
    total: number,
    categoryMap: Map<string, { name: string; groupName: string }>,
): CompositionItem[] {
    return Array.from(bySlug.entries())
        .map(([slug, amountIdr]) => ({
            categorySlug: slug,
            categoryName: categoryMap.get(slug)?.name ?? slug,
            amountIdr,
            sharePercent: total > 0 ? Math.round((amountIdr / total) * 1000) / 10 : 0,
        }))
        .sort((a, b) => b.amountIdr - a.amountIdr);
}

function DonutMiniChart({
    title,
    dotClass,
    titleClass,
    centerLabel,
    items,
    total,
    colors,
    activeIndex,
    onHover,
    onToggle,
}: {
    title: string;
    dotClass: string;
    titleClass: string;
    centerLabel: string;
    items: CompositionItem[];
    total: number;
    colors: string[];
    activeIndex: number | null;
    onHover: (idx: number | null) => void;
    onToggle: (idx: number) => void;
}) {
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const activeItem = activeIndex !== null ? items[activeIndex] ?? null : null;

    return (
        <div className="glass-inset rounded-2xl p-3 flex flex-col items-center gap-2 min-w-0">
            <div className="w-full flex items-center justify-between gap-1 text-xs">
                <span className={`inline-flex items-center gap-1.5 font-bold ${titleClass}`}>
                    <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} />
                    {title}
                </span>
                <span className="font-num text-[11px] font-bold text-ink-muted shrink-0">
                    {items.length} kat.
                </span>
            </div>

            <div className="relative h-32 w-32 sm:h-36 sm:w-36 shrink-0">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                    {items.length === 0 || total <= 0 ? (
                        <circle
                            cx="60"
                            cy="60"
                            r={radius}
                            fill="transparent"
                            stroke="currentColor"
                            strokeWidth="16"
                            strokeDasharray="4 4"
                            className="text-line"
                        />
                    ) : (
                        (() => {
                            let offset = 0;
                            return items.map((cat, idx) => {
                                const fraction = cat.amountIdr / total;
                                const dash = fraction * circumference;
                                const gap = Math.max(0, circumference - dash);
                                const currentOffset = offset;
                                offset += dash;
                                const color = colors[idx % colors.length];
                                const isActive = activeIndex === idx;
                                return (
                                    <circle
                                        key={cat.categorySlug}
                                        cx="60"
                                        cy="60"
                                        r={radius}
                                        fill="transparent"
                                        stroke={color}
                                        strokeWidth={isActive ? 21 : 17}
                                        strokeDasharray={`${dash} ${gap}`}
                                        strokeDashoffset={-currentOffset}
                                        className="cursor-pointer transition-all duration-200"
                                        opacity={activeIndex === null || isActive ? 1 : 0.4}
                                        onMouseEnter={() => onHover(idx)}
                                        onMouseLeave={() => onHover(null)}
                                        onClick={() => onToggle(idx)}
                                    />
                                );
                            });
                        })()
                    )}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-ink-muted">
                        {activeItem ? `${activeItem.sharePercent}%` : centerLabel}
                    </span>
                    <span className="text-xs font-extrabold font-num text-ink leading-tight mt-0.5">
                        {activeItem ? formatCompactIdr(activeItem.amountIdr) : formatCompactIdr(total)}
                    </span>
                </div>
            </div>
        </div>
    );
}

const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatCompactIdr(value: number): string {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
    if (abs >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(1).replace('.', ',')} jt`;
    if (abs >= 1_000) return `Rp ${Math.round(value / 1_000)} rb`;
    return `Rp ${value}`;
}

function getMondayIso(isoDate: string): string {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.getUTCDay(); // 0=Sun, 1=Mon
    const diff = day === 0 ? -6 : 1 - day;
    dt.setUTCDate(dt.getUTCDate() + diff);
    return dt.toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
}

function getMonthBoundsIso(isoDate: string): { start: string; end: string } {
    const [y, m] = isoDate.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return {
        start: `${y}-${mm}-01`,
        end: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
    };
}

function getPresetBounds(preset: ChartPeriod, today: string): { start: string; end: string } {
    if (preset === 'today') return { start: today, end: today };
    if (preset === 'weekly') {
        const start = getMondayIso(today);
        return { start, end: addDaysIso(start, 6) };
    }
    if (preset === 'monthly') return getMonthBoundsIso(today);
    return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` };
}

const GLOBAL_PRESET_OPTIONS: Array<{ value: ChartPeriod; label: string }> = [
    { value: 'today', label: 'Hari Ini' },
    { value: 'weekly', label: 'Minggu Ini' },
    { value: 'monthly', label: 'Bulan Ini' },
    { value: 'yearly', label: 'Tahun Ini' },
];

function formatShortDayMonth(isoDate: string): string {
    const [, m, d] = isoDate.split('-').map(Number);
    return `${d} ${MONTH_SHORT_ID[(m - 1) % 12]}`;
}

function formatMonthLabel(ym: string): string {
    const [y, m] = ym.split('-').map(Number);
    return `${MONTH_SHORT_ID[(m - 1) % 12]} ${y}`;
}

function PeriodPills({
    value,
    onChange,
}: {
    value: ChartPeriod | null;
    onChange: (next: ChartPeriod) => void;
}) {
    return (
        <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-white/50 dark:bg-white/[0.06] p-1 border border-line">
            {PERIOD_OPTIONS.map((opt) => (
                <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChange(opt.value)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                        value === opt.value
                            ? 'bg-palm text-white shadow-sm'
                            : 'text-ink-muted hover:text-ink'
                    }`}
                >
                    {opt.label}
                </button>
            ))}
        </div>
    );
}

export default function ReportsPage() {
    const { showFlash } = useAuth();
    const today = todayIsoDate();
    const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
    const [to, setTo] = useState(`${today.slice(0, 4)}-12-31`);
    const [estateUuid, setEstateUuid] = useState('');
    const [cashflowPeriod, setCashflowPeriod] = useState<ChartPeriod>('monthly');
    const [compositionPeriod, setCompositionPeriod] = useState<ChartPeriod | null>('yearly');
    const [selectedBarKey, setSelectedBarKey] = useState<string | null>(null);
    const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);
    const [activeSlice, setActiveSlice] = useState<{ type: 'income' | 'expense'; index: number } | null>(null);
    const [showPriceForm, setShowPriceForm] = useState(false);
    const [editingPriceUuid, setEditingPriceUuid] = useState<string | null>(null);
    const [pendingDeletePrice, setPendingDeletePrice] = useState<{
        clientUuid: string;
        label: string;
    } | null>(null);

    const [province, setProvince] = useState('Riau');
    const [buyerName, setBuyerName] = useState('');
    const [priceStr, setPriceStr] = useState('');
    const [effectiveDate, setEffectiveDate] = useState(today);

    const estates = useLiveQuery(() => localDb.estates.filter((e) => !e.deletedAt).sortBy('name'), []) ?? [];
    const allCategories = useLiveQuery(() => localDb.categories.toArray(), []) ?? [];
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

    const categoryMap = useMemo(() => {
        const sorted = [...allCategories].sort(
            (a, b) => Number(Boolean(b.deletedAt)) - Number(Boolean(a.deletedAt)) || a.updatedAt.localeCompare(b.updatedAt),
        );
        return new Map(sorted.map((c) => [c.slug, { name: c.name, groupName: c.groupName }]));
    }, [allCategories]);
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

    const cashflowSeries = useMemo(() => {
        const estateFiltered = transactions.filter(
            (t) => !t.deletedAt && (!estateUuid || t.estateUuid === estateUuid),
        );

        const buckets = new Map<
            string,
            {
                key: string;
                label: string;
                incomeIdr: number;
                expenseIdr: number;
                incomeBySlug: Map<string, number>;
                expenseBySlug: Map<string, number>;
            }
        >();

        const addToBucket = (
            key: string,
            label: string,
            tx: { type: 'income' | 'expense'; categorySlug: string; amountIdr: number },
        ) => {
            const entry = buckets.get(key) ?? {
                key,
                label,
                incomeIdr: 0,
                expenseIdr: 0,
                incomeBySlug: new Map<string, number>(),
                expenseBySlug: new Map<string, number>(),
            };
            if (tx.type === 'income') {
                entry.incomeIdr += tx.amountIdr;
                entry.incomeBySlug.set(
                    tx.categorySlug,
                    (entry.incomeBySlug.get(tx.categorySlug) ?? 0) + tx.amountIdr,
                );
            } else {
                entry.expenseIdr += tx.amountIdr;
                entry.expenseBySlug.set(
                    tx.categorySlug,
                    (entry.expenseBySlug.get(tx.categorySlug) ?? 0) + tx.amountIdr,
                );
            }
            buckets.set(key, entry);
        };

        if (cashflowPeriod === 'today') {
            for (const tx of estateFiltered) {
                if (tx.transactionDate !== today) continue;
                addToBucket(today, formatShortDayMonth(today), tx);
            }
        } else {
            const rangeFiltered = estateFiltered.filter(
                (t) => t.transactionDate >= from && t.transactionDate <= to,
            );
            for (const tx of rangeFiltered) {
                let key = '';
                let label = '';
                if (cashflowPeriod === 'weekly') {
                    key = getMondayIso(tx.transactionDate);
                    const end = addDaysIso(key, 6);
                    label = `${formatShortDayMonth(key)}–${formatShortDayMonth(end)}`;
                } else if (cashflowPeriod === 'monthly') {
                    key = tx.transactionDate.slice(0, 7);
                    label = formatMonthLabel(key);
                } else {
                    key = tx.transactionDate.slice(0, 4);
                    label = key;
                }
                addToBucket(key, label, tx);
            }
        }

        return Array.from(buckets.values())
            .sort((a, b) => a.key.localeCompare(b.key))
            .map((b) => ({ ...b, netIdr: b.incomeIdr - b.expenseIdr }));
    }, [transactions, estateUuid, cashflowPeriod, today, from, to]);

    const maxCashflowAmount = Math.max(
        1,
        ...cashflowSeries.map((m) => Math.max(m.incomeIdr, m.expenseIdr)),
    );

    const selectedBar = useMemo(
        () => (selectedBarKey ? cashflowSeries.find((b) => b.key === selectedBarKey) ?? null : null),
        [cashflowSeries, selectedBarKey],
    );

    const activeBar = useMemo(() => {
        if (cashflowSeries.length === 0) return null;
        if (hoveredBarKey) {
            const hovered = cashflowSeries.find((b) => b.key === hoveredBarKey);
            if (hovered) return hovered;
        }
        return selectedBar ?? cashflowSeries[cashflowSeries.length - 1];
    }, [cashflowSeries, hoveredBarKey, selectedBar]);

    const activePreset = useMemo<ChartPeriod | null>(() => {
        for (const opt of GLOBAL_PRESET_OPTIONS) {
            const bounds = getPresetBounds(opt.value, today);
            if (from === bounds.start && to === bounds.end) return opt.value;
        }
        return null;
    }, [from, to, today]);

    const applyGlobalPreset = (preset: ChartPeriod) => {
        const bounds = getPresetBounds(preset, today);
        setFrom(bounds.start);
        setTo(bounds.end);
        setCompositionPeriod(preset);
        setSelectedBarKey(null);
        setHoveredBarKey(null);
        setActiveSlice(null);
        setCashflowPeriod(
            preset === 'today' ? 'today' : preset === 'yearly' ? 'monthly' : 'weekly',
        );
    };

    const handleCustomDateChange = (field: 'from' | 'to', value: string) => {
        if (field === 'from') setFrom(value);
        else setTo(value);
        setCompositionPeriod(null);
        setSelectedBarKey(null);
        setHoveredBarKey(null);
        setActiveSlice(null);
        if (cashflowPeriod === 'today') {
            setCashflowPeriod('monthly');
        }
    };

    const cashflowComposition = useMemo(() => {
        if (selectedBar) {
            return {
                incomeItems: buildCompositionItems(selectedBar.incomeBySlug, selectedBar.incomeIdr, categoryMap),
                expenseItems: buildCompositionItems(selectedBar.expenseBySlug, selectedBar.expenseIdr, categoryMap),
                totalIncome: selectedBar.incomeIdr,
                totalExpense: selectedBar.expenseIdr,
                periodLabel: selectedBar.label,
                isFromBar: true,
            };
        }

        const weekStart = getMondayIso(today);
        const weekEnd = addDaysIso(weekStart, 6);
        const monthPrefix = today.slice(0, 7);
        const yearPrefix = today.slice(0, 4);

        const incomeBySlug = new Map<string, number>();
        const expenseBySlug = new Map<string, number>();
        let totalIncome = 0;
        let totalExpense = 0;

        for (const tx of transactions) {
            if (tx.deletedAt) continue;
            if (estateUuid && tx.estateUuid !== estateUuid) continue;

            if (compositionPeriod === null) {
                if (tx.transactionDate < from || tx.transactionDate > to) continue;
            } else if (compositionPeriod === 'today') {
                if (tx.transactionDate !== today) continue;
            } else if (compositionPeriod === 'weekly') {
                if (tx.transactionDate < weekStart || tx.transactionDate > weekEnd) continue;
            } else if (compositionPeriod === 'monthly') {
                if (!tx.transactionDate.startsWith(monthPrefix)) continue;
            } else if (!tx.transactionDate.startsWith(yearPrefix)) {
                continue;
            }

            if (tx.type === 'income') {
                incomeBySlug.set(tx.categorySlug, (incomeBySlug.get(tx.categorySlug) ?? 0) + tx.amountIdr);
                totalIncome += tx.amountIdr;
            } else {
                expenseBySlug.set(tx.categorySlug, (expenseBySlug.get(tx.categorySlug) ?? 0) + tx.amountIdr);
                totalExpense += tx.amountIdr;
            }
        }

        const periodLabel =
            compositionPeriod === null
                ? `${formatDateId(from)} – ${formatDateId(to)}`
                : compositionPeriod === 'today'
                  ? `Hari ini · ${formatDateId(today)}`
                  : compositionPeriod === 'weekly'
                    ? `Minggu ini · ${formatShortDayMonth(weekStart)}–${formatShortDayMonth(weekEnd)}`
                    : compositionPeriod === 'monthly'
                      ? `Bulan ini · ${formatMonthLabel(monthPrefix)}`
                      : `Tahun ${yearPrefix}`;

        return {
            incomeItems: buildCompositionItems(incomeBySlug, totalIncome, categoryMap),
            expenseItems: buildCompositionItems(expenseBySlug, totalExpense, categoryMap),
            totalIncome,
            totalExpense,
            periodLabel,
            isFromBar: false,
        };
    }, [selectedBar, transactions, estateUuid, compositionPeriod, today, from, to, categoryMap]);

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

    const resetPriceForm = () => {
        setEditingPriceUuid(null);
        setProvince('Riau');
        setBuyerName('');
        setPriceStr('');
        setEffectiveDate(today);
        setShowPriceForm(false);
    };

    const startEditPrice = (ref: {
        clientUuid: string;
        province: string;
        buyerName: string | null;
        pricePerKg: number;
        effectiveDate: string;
    }) => {
        setEditingPriceUuid(ref.clientUuid);
        setProvince(ref.province);
        setBuyerName(ref.buyerName || ref.province);
        setPriceStr(formatIntegerInput(String(ref.pricePerKg)));
        setEffectiveDate(ref.effectiveDate);
        setShowPriceForm(true);
    };

    const handleAddPrice = async (e: FormEvent) => {
        e.preventDefault();
        const pricePerKg = parseIntegerInput(priceStr);
        if (!Number.isFinite(pricePerKg) || pricePerKg <= 0) return;

        if (editingPriceUuid) {
            await updatePriceReferenceLocal(editingPriceUuid, {
                province,
                buyerName,
                pricePerKg,
                effectiveDate,
            });
            resetPriceForm();
            showFlash('success', 'Catatan harga TBS diperbarui.');
        } else {
            await createPriceReferenceLocal({
                province,
                buyerName,
                pricePerKg,
                effectiveDate,
            });
            resetPriceForm();
            showFlash('success', 'Catatan harga RAM disimpan.');
        }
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
                <div className="no-print glass-card rounded-[24px] p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
                        <span className="text-xs font-semibold text-ink-muted">Periode Cepat</span>
                        <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-white/50 dark:bg-white/[0.06] p-1 border border-line">
                            {GLOBAL_PRESET_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => applyGlobalPreset(opt.value)}
                                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                                        activePreset === opt.value
                                            ? 'bg-palm text-white shadow-sm'
                                            : 'text-ink-muted hover:text-ink'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-3">
                        <div className="space-y-1 min-w-[130px] flex-1">
                            <label className="block text-xs font-semibold text-ink-muted">Dari</label>
                            <input
                                type="date"
                                value={from}
                                onChange={(e) => handleCustomDateChange('from', e.target.value)}
                                className="glass-input w-full h-11 rounded-2xl px-3 text-sm"
                            />
                        </div>
                        <div className="space-y-1 min-w-[130px] flex-1">
                            <label className="block text-xs font-semibold text-ink-muted">Sampai</label>
                            <input
                                type="date"
                                value={to}
                                onChange={(e) => handleCustomDateChange('to', e.target.value)}
                                className="glass-input w-full h-11 rounded-2xl px-3 text-sm"
                            />
                        </div>
                        <div className="space-y-1 min-w-[150px] flex-1">
                            <label className="block text-xs font-semibold text-ink-muted">Kebun</label>
                            <GlassSelect
                                value={estateUuid}
                                onChange={(next) => {
                                    setEstateUuid(next);
                                    setSelectedBarKey(null);
                                    setHoveredBarKey(null);
                                    setActiveSlice(null);
                                }}
                                options={[
                                    { value: '', label: 'Semua Kebun' },
                                    ...estates.map((est) => ({ value: est.clientUuid, label: est.name })),
                                ]}
                            />
                        </div>
                    </div>
                </div>

                {/* KPI Grid (Liquid Glass Metric Cards) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="animate-card-in stagger-1 glass-card-interactive glass-card rounded-[26px] p-5 bg-gradient-to-br from-palm-soft/45 via-white/25 to-lime-soft/40 dark:from-white/[0.05] dark:via-transparent dark:to-white/[0.02] min-w-0 flex flex-col gap-3">
                        <div className="min-w-0">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                                {report.netProfitIdr < 0 ? 'Rugi Bersih' : 'Keuntungan Bersih'}
                            </p>
                            <p
                                className={`mt-1.5 text-2xl font-extrabold font-num break-words ${
                                    report.netProfitIdr < 0 ? 'text-danger' : 'text-palm'
                                }`}
                            >
                                {formatIdr(report.netProfitIdr)}
                            </p>
                        </div>
                        <div className="mt-auto pt-3 border-t border-line space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                <span className="inline-flex items-center gap-1 text-ink-muted">
                                    <ArrowUpRight className="h-3.5 w-3.5 text-palm shrink-0" strokeWidth={2} />
                                    Uang Masuk
                                </span>
                                <span className="font-bold font-num text-palm whitespace-nowrap">
                                    {formatIdr(report.totalIncomeIdr)}
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                <span className="inline-flex items-center gap-1 text-ink-muted">
                                    <ArrowDownRight className="h-3.5 w-3.5 text-danger shrink-0" strokeWidth={2} />
                                    Uang Keluar
                                </span>
                                <span className="font-bold font-num text-danger whitespace-nowrap">
                                    {formatIdr(report.totalExpenseIdr)}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="animate-card-in stagger-2 glass-card-interactive glass-card rounded-[26px] p-5 bg-gradient-to-br from-amber-soft/40 via-white/30 to-white/20 dark:from-amber-soft/55 dark:via-transparent dark:to-transparent min-w-0 flex flex-col gap-3">
                        <div className="min-w-0">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                                Biaya Modal / Kg (HPP)
                            </p>
                            <p className="mt-1.5 text-2xl font-extrabold font-num text-amber-earth break-words">
                                {report.hppPerKg !== null ? `${formatIdr(report.hppPerKg)}/kg` : '-'}
                            </p>
                        </div>
                        <div className="mt-auto pt-3 border-t border-line space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                <span className="text-ink-muted">Titik Impas</span>
                                <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[11px] font-bold text-amber-earth whitespace-nowrap">
                                    {report.hppPerKg !== null ? 'Balik Modal' : 'Belum Ada Panen'}
                                </span>
                            </div>
                            <p className="text-[11px] leading-snug text-ink-muted">
                                {report.hppPerKg !== null
                                    ? 'Jual di atas harga ini agar untung'
                                    : 'Catat panen untuk hitung modal/kg'}
                            </p>
                        </div>
                    </div>

                    <div className="animate-card-in stagger-3 glass-card-interactive glass-card rounded-[26px] p-5 bg-gradient-to-br from-sky-soft/40 via-white/30 to-white/20 dark:from-sky-soft/55 dark:via-transparent dark:to-transparent min-w-0 flex flex-col gap-3">
                        <div className="min-w-0">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                                Harga Jual Rata-rata
                            </p>
                            <p className="mt-1.5 text-2xl font-extrabold font-num text-ink break-words">
                                {report.averagePricePerKg !== null ? `${formatIdr(report.averagePricePerKg)}/kg` : '-'}
                            </p>
                        </div>
                        <div className="mt-auto pt-3 border-t border-line space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                <span className="text-ink-muted">
                                    {report.marginPerKg !== null && report.marginPerKg < 0 ? 'Rugi / kg' : 'Untung / kg'}
                                </span>
                                {report.marginPerKg !== null ? (
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold font-num whitespace-nowrap ${
                                            report.marginPerKg < 0
                                                ? 'bg-danger-soft text-danger'
                                                : 'bg-palm-soft text-palm'
                                        }`}
                                    >
                                        {report.marginPerKg < 0 ? '−' : '+'}
                                        {formatIdr(Math.abs(report.marginPerKg))}
                                    </span>
                                ) : (
                                    <span className="font-semibold text-ink-muted">—</span>
                                )}
                            </div>
                            <p className="text-[11px] leading-snug text-ink-muted">
                                {report.marginPerKg !== null
                                    ? 'Harga jual dikurangi biaya modal'
                                    : 'Belum ada panen di periode ini'}
                            </p>
                        </div>
                    </div>

                    <div className="animate-card-in stagger-4 glass-card-interactive glass-card rounded-[26px] p-5 min-w-0 flex flex-col gap-3">
                        <div className="min-w-0">
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                                Total Panen Bersih
                            </p>
                            <p className="mt-1.5 text-2xl font-extrabold font-num text-ink break-words">
                                {formatKg(report.totalNetWeightKg)}
                            </p>
                        </div>
                        <div className="mt-auto pt-3 border-t border-line space-y-1.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                <span className="text-ink-muted">Frekuensi</span>
                                <span className="font-bold font-num text-ink whitespace-nowrap">
                                    {report.harvestCount}x panen
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                <span className="text-ink-muted">Hasil / Hektar</span>
                                <span className="font-bold font-num text-palm whitespace-nowrap">
                                    {report.yieldTonPerHectare !== null
                                        ? `${formatNumberId(report.yieldTonPerHectare)} Ton/Ha`
                                        : '—'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Cashflow Bar Chart + Dual Composition Pie Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <section className="lg:col-span-7 min-w-0 glass-card rounded-[28px] p-5 sm:p-6 flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
                            <div className="space-y-1 min-w-0">
                                <h2 className="text-base font-bold text-ink">Pemasukan vs Pengeluaran</h2>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold">
                                    <span className="inline-flex items-center gap-1.5 text-palm">
                                        <span className="h-2.5 w-2.5 rounded-full bg-palm" /> Pemasukan
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 text-danger">
                                        <span className="h-2.5 w-2.5 rounded-full bg-[#e38676]" /> Pengeluaran
                                    </span>
                                    <span className="text-[11px] font-medium text-ink-muted">
                                        · Klik batang untuk sinkron ke pie chart
                                    </span>
                                </div>
                            </div>
                            <PeriodPills
                                value={cashflowPeriod}
                                onChange={(next) => {
                                    setCashflowPeriod(next);
                                    setSelectedBarKey(null);
                                    setHoveredBarKey(null);
                                    setActiveSlice(null);
                                }}
                            />
                        </div>

                        {cashflowSeries.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center py-12">
                                <p className="text-center text-sm text-ink-muted">
                                    Belum ada data arus kas pada filter ini.
                                </p>
                            </div>
                        ) : (
                            <div className="flex-1 flex flex-col gap-3 min-h-0">
                                {activeBar && (
                                    <div className="shrink-0 glass-inset rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-ink">{activeBar.label}</span>
                                            {selectedBar?.key === activeBar.key && (
                                                <span className="rounded-full bg-palm-soft px-2 py-0.5 text-[10px] font-bold text-palm">
                                                    Terpilih
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3 font-num">
                                            <span className="text-palm font-semibold">
                                                Masuk: {formatIdr(activeBar.incomeIdr)}
                                            </span>
                                            <span className="text-danger font-semibold">
                                                Keluar: {formatIdr(activeBar.expenseIdr)}
                                            </span>
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 font-bold ${
                                                    activeBar.netIdr < 0
                                                        ? 'bg-danger-soft text-danger'
                                                        : 'bg-palm-soft text-palm'
                                                }`}
                                            >
                                                Bersih: {formatIdr(activeBar.netIdr)}
                                            </span>
                                        </div>
                                    </div>
                                )}

                                <div className="flex-1 flex gap-2.5 items-stretch min-h-[260px]">
                                    {/* Y-axis ticks */}
                                    <div className="flex flex-col justify-between pb-7 pt-1 text-[10px] font-num text-ink-muted text-right shrink-0 select-none">
                                        <span>{formatCompactIdr(maxCashflowAmount)}</span>
                                        <span>{formatCompactIdr(Math.round(maxCashflowAmount * 0.66))}</span>
                                        <span>{formatCompactIdr(Math.round(maxCashflowAmount * 0.33))}</span>
                                        <span>Rp 0</span>
                                    </div>

                                    {/* Scrollable Bar Plot */}
                                    <div className="flex-1 min-w-0 overflow-x-auto pb-1 flex flex-col">
                                        <div className="relative min-w-full w-max flex-1 flex flex-col">
                                            {/* Gridlines */}
                                            <div className="pointer-events-none absolute inset-x-0 top-1 bottom-7 flex flex-col justify-between">
                                                <div className="border-t border-dashed border-line/70" />
                                                <div className="border-t border-dashed border-line/70" />
                                                <div className="border-t border-dashed border-line/70" />
                                                <div className="border-t border-line" />
                                            </div>

                                            <div className="relative flex-1 flex items-stretch justify-around gap-3 sm:gap-4 min-h-[256px] pt-1 px-2">
                                                {cashflowSeries.map((b) => {
                                                    const incomePct = Math.max(
                                                        Math.round((b.incomeIdr / maxCashflowAmount) * 100),
                                                        b.incomeIdr > 0 ? 4 : 0,
                                                    );
                                                    const expensePct = Math.max(
                                                        Math.round((b.expenseIdr / maxCashflowAmount) * 100),
                                                        b.expenseIdr > 0 ? 4 : 0,
                                                    );
                                                    const isLocked = selectedBar?.key === b.key;
                                                    const isHighlighted = activeBar?.key === b.key;
                                                    return (
                                                        <button
                                                            key={b.key}
                                                            type="button"
                                                            aria-pressed={isLocked}
                                                            onClick={() => {
                                                                setSelectedBarKey((prev) =>
                                                                    prev === b.key ? null : b.key,
                                                                );
                                                                setActiveSlice(null);
                                                            }}
                                                            onMouseEnter={() => setHoveredBarKey(b.key)}
                                                            onMouseLeave={() => setHoveredBarKey(null)}
                                                            className={`group flex flex-col items-center gap-2 min-w-[54px] sm:min-w-[64px] cursor-pointer rounded-xl px-1.5 transition-colors ${
                                                                isLocked
                                                                    ? 'bg-palm-soft/45 dark:bg-white/[0.09] ring-1 ring-palm/40'
                                                                    : isHighlighted
                                                                      ? 'bg-white/40 dark:bg-white/[0.06]'
                                                                      : 'hover:bg-white/25 dark:hover:bg-white/[0.03]'
                                                            }`}
                                                        >
                                                            <div className="relative flex-1 w-full">
                                                                <div className="absolute inset-0 flex items-end justify-center gap-1.5 sm:gap-2">
                                                                    <div
                                                                        className="w-5 sm:w-6 rounded-t-lg bg-gradient-to-t from-[#2e9960] to-[#7ee2a8] transition-all duration-300"
                                                                        style={{ height: `${incomePct}%` }}
                                                                        title={`Pemasukan: ${formatIdr(b.incomeIdr)}`}
                                                                    />
                                                                    <div
                                                                        className="w-5 sm:w-6 rounded-t-lg bg-gradient-to-t from-[#dc6e5e] to-[#f4b4a2] transition-all duration-300"
                                                                        style={{ height: `${expensePct}%` }}
                                                                        title={`Pengeluaran: ${formatIdr(b.expenseIdr)}`}
                                                                    />
                                                                </div>
                                                            </div>
                                                            <span
                                                                className={`shrink-0 h-5 flex items-center text-[11px] font-bold whitespace-nowrap ${
                                                                    isLocked
                                                                        ? 'text-palm'
                                                                        : 'text-ink-muted group-hover:text-ink'
                                                                }`}
                                                            >
                                                                {b.label}
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </section>

                    <section className="lg:col-span-5 min-w-0 glass-card rounded-[28px] p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                                <h2 className="text-base font-bold text-ink">Komposisi Arus Kas Kebun</h2>
                                {cashflowComposition.isFromBar ? (
                                    <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-palm-soft px-2.5 py-0.5 text-[11px] font-bold text-palm">
                                        <span>Bar: {cashflowComposition.periodLabel}</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedBarKey(null);
                                                setActiveSlice(null);
                                            }}
                                            className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-palm/20 cursor-pointer"
                                            aria-label="Hapus pilihan bar"
                                            title="Kembali ke seluruh periode"
                                        >
                                            <X className="h-3 w-3" strokeWidth={2.2} />
                                        </button>
                                    </div>
                                ) : (
                                    <p className="text-[11px] font-medium text-ink-muted mt-0.5">
                                        {cashflowComposition.periodLabel}
                                    </p>
                                )}
                            </div>
                            <PeriodPills
                                value={cashflowComposition.isFromBar ? null : compositionPeriod}
                                onChange={(next) => {
                                    setSelectedBarKey(null);
                                    setCompositionPeriod((prev) =>
                                        !cashflowComposition.isFromBar && prev === next && activePreset === null
                                            ? null
                                            : next,
                                    );
                                    setActiveSlice(null);
                                }}
                            />
                        </div>

                        {cashflowComposition.incomeItems.length === 0 &&
                        cashflowComposition.expenseItems.length === 0 ? (
                            <p className="py-12 text-center text-sm text-ink-muted">
                                Belum ada pemasukan maupun pengeluaran pada filter ini.
                            </p>
                        ) : (
                            <div className="space-y-4">
                                {/* Dual SVG Donut / Pie Charts: Pemasukan & Pengeluaran */}
                                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                                    <DonutMiniChart
                                        title="Pemasukan"
                                        dotClass="bg-palm"
                                        titleClass="text-palm"
                                        centerLabel="Total Masuk"
                                        items={cashflowComposition.incomeItems}
                                        total={cashflowComposition.totalIncome}
                                        colors={INCOME_PIE_COLORS}
                                        activeIndex={activeSlice?.type === 'income' ? activeSlice.index : null}
                                        onHover={(idx) =>
                                            setActiveSlice(idx === null ? null : { type: 'income', index: idx })
                                        }
                                        onToggle={(idx) =>
                                            setActiveSlice((prev) =>
                                                prev?.type === 'income' && prev.index === idx
                                                    ? null
                                                    : { type: 'income', index: idx },
                                            )
                                        }
                                    />
                                    <DonutMiniChart
                                        title="Pengeluaran"
                                        dotClass="bg-[#e38676]"
                                        titleClass="text-danger"
                                        centerLabel="Total Keluar"
                                        items={cashflowComposition.expenseItems}
                                        total={cashflowComposition.totalExpense}
                                        colors={EXPENSE_PIE_COLORS}
                                        activeIndex={activeSlice?.type === 'expense' ? activeSlice.index : null}
                                        onHover={(idx) =>
                                            setActiveSlice(idx === null ? null : { type: 'expense', index: idx })
                                        }
                                        onToggle={(idx) =>
                                            setActiveSlice((prev) =>
                                                prev?.type === 'expense' && prev.index === idx
                                                    ? null
                                                    : { type: 'expense', index: idx },
                                            )
                                        }
                                    />
                                </div>

                                {/* Dual Legend List */}
                                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-bold">
                                            <span className="uppercase tracking-wider text-palm">Pemasukan</span>
                                            <span className="font-num text-palm">
                                                {formatIdr(cashflowComposition.totalIncome)}
                                            </span>
                                        </div>
                                        {cashflowComposition.incomeItems.length === 0 ? (
                                            <p className="px-2.5 py-1 text-xs text-ink-muted">
                                                Belum ada pemasukan.
                                            </p>
                                        ) : (
                                            cashflowComposition.incomeItems.map((cat, idx) => {
                                                const color = INCOME_PIE_COLORS[idx % INCOME_PIE_COLORS.length];
                                                const isActive =
                                                    activeSlice?.type === 'income' && activeSlice.index === idx;
                                                return (
                                                    <button
                                                        key={`in-${cat.categorySlug}`}
                                                        type="button"
                                                        onMouseEnter={() =>
                                                            setActiveSlice({ type: 'income', index: idx })
                                                        }
                                                        onMouseLeave={() => setActiveSlice(null)}
                                                        onClick={() =>
                                                            setActiveSlice((prev) =>
                                                                prev?.type === 'income' && prev.index === idx
                                                                    ? null
                                                                    : { type: 'income', index: idx },
                                                            )
                                                        }
                                                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                                            isActive
                                                                ? 'bg-white/55 dark:bg-white/10'
                                                                : 'hover:bg-white/35 dark:hover:bg-white/5'
                                                        }`}
                                                    >
                                                        <span className="flex items-center gap-2 min-w-0">
                                                            <span
                                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                                style={{ backgroundColor: color }}
                                                            />
                                                            <span className="font-semibold text-ink truncate">
                                                                {cat.categoryName}
                                                            </span>
                                                        </span>
                                                        <span className="font-bold font-num text-ink shrink-0">
                                                            {formatIdr(cat.amountIdr)} ({cat.sharePercent}%)
                                                        </span>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>

                                    <div className="pt-2 border-t border-line space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-bold">
                                            <span className="uppercase tracking-wider text-danger">Pengeluaran</span>
                                            <span className="font-num text-danger">
                                                {formatIdr(cashflowComposition.totalExpense)}
                                            </span>
                                        </div>
                                        {cashflowComposition.expenseItems.length === 0 ? (
                                            <p className="px-2.5 py-1 text-xs text-ink-muted">
                                                Belum ada pengeluaran.
                                            </p>
                                        ) : (
                                            cashflowComposition.expenseItems.map((cat, idx) => {
                                                const color = EXPENSE_PIE_COLORS[idx % EXPENSE_PIE_COLORS.length];
                                                const isActive =
                                                    activeSlice?.type === 'expense' && activeSlice.index === idx;
                                                return (
                                                    <button
                                                        key={`out-${cat.categorySlug}`}
                                                        type="button"
                                                        onMouseEnter={() =>
                                                            setActiveSlice({ type: 'expense', index: idx })
                                                        }
                                                        onMouseLeave={() => setActiveSlice(null)}
                                                        onClick={() =>
                                                            setActiveSlice((prev) =>
                                                                prev?.type === 'expense' && prev.index === idx
                                                                    ? null
                                                                    : { type: 'expense', index: idx },
                                                            )
                                                        }
                                                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                                            isActive
                                                                ? 'bg-white/55 dark:bg-white/10'
                                                                : 'hover:bg-white/35 dark:hover:bg-white/5'
                                                        }`}
                                                    >
                                                        <span className="flex items-center gap-2 min-w-0">
                                                            <span
                                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                                style={{ backgroundColor: color }}
                                                            />
                                                            <span className="font-semibold text-ink truncate">
                                                                {cat.categoryName}
                                                            </span>
                                                        </span>
                                                        <span className="font-bold font-num text-ink shrink-0">
                                                            {formatIdr(cat.amountIdr)} ({cat.sharePercent}%)
                                                        </span>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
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
                            onClick={() => {
                                if (showPriceForm) {
                                    resetPriceForm();
                                } else {
                                    setEditingPriceUuid(null);
                                    setShowPriceForm(true);
                                }
                            }}
                            className="no-print btn-lime-accent inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
                        >
                            <Plus className="h-4 w-4" strokeWidth={2} />
                            {showPriceForm ? 'Tutup Form' : 'Catat Harga RAM'}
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
                                    onChange={(e) => setPriceStr(formatIntegerInput(e.target.value))}
                                    placeholder="3.050"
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
                            <div className="flex items-center gap-2">
                                <button
                                    type="submit"
                                    className="btn-primary-pill flex-1 h-10 rounded-full px-4 text-xs font-bold cursor-pointer"
                                >
                                    {editingPriceUuid ? 'Simpan Perubahan' : 'Simpan Harga'}
                                </button>
                                {editingPriceUuid && (
                                    <button
                                        type="button"
                                        onClick={resetPriceForm}
                                        className="btn-glass-pill h-10 rounded-full px-3 text-xs font-bold text-ink-muted cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                )}
                            </div>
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
                                <div className="no-print flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => startEditPrice(ref)}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-palm-soft hover:text-palm cursor-pointer"
                                        aria-label="Edit catatan harga"
                                    >
                                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.85} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setPendingDeletePrice({
                                                clientUuid: ref.clientUuid,
                                                label: `${ref.buyerName || ref.province} (${formatIdr(ref.pricePerKg)}/kg · ${formatDateId(ref.effectiveDate)})`,
                                            })
                                        }
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                        aria-label="Hapus catatan harga"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.85} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <ConfirmDeleteModal
                    open={pendingDeletePrice !== null}
                    title="Hapus Catatan Harga?"
                    description={`Catatan harga TBS ${pendingDeletePrice?.label ?? ''} akan dihapus.`}
                    onClose={() => setPendingDeletePrice(null)}
                    onConfirm={async () => {
                        if (!pendingDeletePrice) return;
                        await deletePriceReferenceLocal(pendingDeletePrice.clientUuid);
                        showFlash('success', 'Catatan harga dihapus.');
                    }}
                />
            </div>
    );
}
