import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    BookmarkCheck,
    Check,
    ChevronDown,
    ChevronUp,
    Copy,
    MessageCircle,
    RotateCcw,
    Save,
    Sparkles,
    Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/layouts/AppShell';
import {
    buildWhatsAppReceiptText,
    calculateTbsPreview,
    type CalculatorDraft,
    type LaborMode,
    type SimpleCostMode,
} from '@/lib/calculator';
import { formatDateId, formatIdr, formatKg, formatNumberId, generateUuid } from '@/lib/format';
import {
    clearPendingDraft,
    enqueueOfflineHarvest,
    loadLastPrice,
    loadPendingDraft,
    saveLastPrice,
    savePendingDraft,
} from '@/lib/storage';
import type { Estate, HarvestRecord, SharedPageProps, TbsPriceReference } from '@/types/sawit';

interface CalculatorPageProps {
    publicPriceReferences: TbsPriceReference[];
    personalPriceReferences: TbsPriceReference[];
    estates: Estate[];
    recentHarvests: HarvestRecord[];
    lastUsedPrice: number;
}

function todayIso(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function createInitialDraft(defaultPrice: number, defaultEstateId: string): CalculatorDraft {
    return {
        estate_id: defaultEstateId,
        harvest_date: todayIso(),
        gross_weight_kg: '',
        tare_weight_kg: '',
        sortation_percent: '3',
        price_per_kg: String(defaultPrice),
        bunch_count: '',
        labor_mode: 'per_kg',
        labor_rate: '200',
        langsir_mode: 'per_kg',
        langsir_rate: '50',
        transport_mode: 'per_kg',
        transport_rate: '100',
        other_deduction_idr: '',
        buyer_ram_name: '',
        notes: '',
    };
}

export default function CalculatorIndex({
    publicPriceReferences,
    personalPriceReferences,
    estates,
    recentHarvests,
    lastUsedPrice,
}: CalculatorPageProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const defaultEstateId = estates.length > 0 ? String(estates[0].id) : '';

    const [draft, setDraft] = useState<CalculatorDraft>(() => createInitialDraft(lastUsedPrice, defaultEstateId));
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [copied, setCopied] = useState(false);
    const [saving, setSaving] = useState(false);
    const [restoredFromGuest, setRestoredFromGuest] = useState(false);
    const [localNotice, setLocalNotice] = useState<string | null>(null);
    const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateUuid());

    useEffect(() => {
        const pending = loadPendingDraft();
        if (pending) {
            setDraft((prev) => ({
                ...prev,
                ...pending,
                estate_id: pending.estate_id || defaultEstateId,
            }));
            if (auth.user) {
                setRestoredFromGuest(true);
            }
            return;
        }

        const storedPrice = loadLastPrice();
        if (storedPrice && storedPrice > 0) {
            setDraft((prev) => ({ ...prev, price_per_kg: String(storedPrice) }));
        }
    }, [auth.user, defaultEstateId]);

    const preview = useMemo(() => calculateTbsPreview(draft), [draft]);

    const selectedEstateName = useMemo(
        () => estates.find((e) => String(e.id) === draft.estate_id)?.name,
        [estates, draft.estate_id],
    );

    const updateField = <K extends keyof CalculatorDraft>(key: K, value: CalculatorDraft[K]) => {
        setDraft((prev) => {
            const next = { ...prev, [key]: value };
            if (key === 'price_per_kg') {
                const parsed = Number.parseInt(String(value).replace(/[^\d]/g, ''), 10);
                if (Number.isFinite(parsed) && parsed > 0) {
                    saveLastPrice(parsed);
                }
            }
            return next;
        });
        setLocalNotice(null);
    };

    const applyPricePreset = (ref: TbsPriceReference) => {
        updateField('price_per_kg', String(ref.price_per_kg));
        if (ref.buyer_name && !draft.buyer_ram_name) {
            updateField('buyer_ram_name', ref.buyer_name);
        }
    };

    const handleReset = () => {
        clearPendingDraft();
        setRestoredFromGuest(false);
        setIdempotencyKey(generateUuid());
        setDraft(createInitialDraft(preview.pricePerKg || lastUsedPrice, defaultEstateId));
        setLocalNotice(null);
    };

    const receiptText = useMemo(
        () => buildWhatsAppReceiptText(draft, preview, selectedEstateName),
        [draft, preview, selectedEstateName],
    );

    const handleCopyReceipt = async () => {
        try {
            await navigator.clipboard.writeText(receiptText);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            setLocalNotice('Gagal menyalin otomatis. Gunakan tombol Kirim WhatsApp.');
        }
    };

    const handleShareWhatsApp = () => {
        const url = `https://wa.me/?text=${encodeURIComponent(receiptText)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const handleSaveToLedger = () => {
        if (preview.grossWeightKg <= 0) {
            setLocalNotice('Masukkan berat kotor (Bruto kg) terlebih dahulu sebelum menyimpan.');
            return;
        }

        if (!auth.user) {
            savePendingDraft(draft);
            router.visit('/register');
            return;
        }

        const payload = {
            idempotency_key: idempotencyKey,
            estate_id: draft.estate_id ? Number(draft.estate_id) : null,
            harvest_date: draft.harvest_date || todayIso(),
            gross_weight_kg: preview.grossWeightKg,
            tare_weight_kg: preview.tareWeightKg,
            sortation_percent: preview.sortationPercent,
            price_per_kg: preview.pricePerKg,
            bunch_count: preview.bunchCount,
            labor_mode: draft.labor_mode,
            labor_rate: Number.parseInt(draft.labor_rate.replace(/[^\d]/g, ''), 10) || 0,
            langsir_mode: draft.langsir_mode,
            langsir_rate: Number.parseInt(draft.langsir_rate.replace(/[^\d]/g, ''), 10) || 0,
            transport_mode: draft.transport_mode,
            transport_rate: Number.parseInt(draft.transport_rate.replace(/[^\d]/g, ''), 10) || 0,
            other_deduction_idr: preview.otherDeductionIdr,
            buyer_ram_name: draft.buyer_ram_name.trim() || null,
            notes: draft.notes.trim() || null,
        };

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            enqueueOfflineHarvest({
                idempotency_key: idempotencyKey,
                saved_at: new Date().toISOString(),
                payload,
            });
            clearPendingDraft();
            setIdempotencyKey(generateUuid());
            setLocalNotice('Sinyal offline: catatan panen disimpan ke antrean lokal dan siap disinkronkan saat online.');
            return;
        }

        setSaving(true);
        router.post('/harvests', payload, {
            preserveScroll: true,
            onSuccess: () => {
                clearPendingDraft();
                setRestoredFromGuest(false);
                setIdempotencyKey(generateUuid());
                setDraft((prev) => ({
                    ...prev,
                    gross_weight_kg: '',
                    tare_weight_kg: '',
                    bunch_count: '',
                    other_deduction_idr: '',
                    notes: '',
                }));
            },
            onFinish: () => setSaving(false),
        });
    };

    const handleDeleteHarvest = (harvestId: number) => {
        if (!window.confirm('Hapus catatan panen ini beserta pemasukan & biaya terkait di Buku Kas?')) {
            return;
        }
        router.delete(`/harvests/${harvestId}`, { preserveScroll: true });
    };

    const quickPriceChips = useMemo(() => {
        const merged = [...personalPriceReferences.slice(0, 3), ...publicPriceReferences.slice(0, 5)];
        const seen = new Set<string>();
        return merged.filter((item) => {
            const k = `${item.province}-${item.price_per_kg}-${item.buyer_name ?? ''}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });
    }, [personalPriceReferences, publicPriceReferences]);

    return (
        <AppShell>
            <Head title="Kalkulator Hasil Panen Sawit (TBS)" />

            <div className="space-y-6">
                {/* Page Header */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-palm-soft px-3 py-1 text-xs font-semibold text-palm mb-2">
                            <Sparkles className="h-3.5 w-3.5" />
                            Gratis untuk Petani Sawit — Harga Bebas Ubah
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Kalkulator Panen TBS Sawit
                        </h1>
                        <p className="text-sm text-ink-muted mt-1 max-w-2xl">
                            Hitung cepat berat bersih, potongan sortasi, upah panen, dan hasil bersih sesuai harga per kg hari ini.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                        <RotateCcw className="h-4 w-4" />
                        Reset Hitungan
                    </button>
                </div>

                {restoredFromGuest && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-palm/30 bg-palm-soft px-4 py-3 text-sm text-palm">
                        <div className="flex items-center gap-2 font-medium">
                            <BookmarkCheck className="h-4 w-4 shrink-0" />
                            <span>Hitungan panen Anda sebelumnya telah dipulihkan. Klik Simpan ke Buku Kas untuk mencatatnya.</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                clearPendingDraft();
                                setRestoredFromGuest(false);
                            }}
                            className="text-xs font-bold underline cursor-pointer"
                        >
                            Tutup
                        </button>
                    </div>
                )}

                {localNotice && (
                    <div className="flex items-center gap-2.5 rounded-2xl border border-amber-earth/30 bg-amber-soft px-4 py-3 text-sm font-medium text-amber-earth">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{localNotice}</span>
                    </div>
                )}

                {/* Main Responsive 2-Column Workspace */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Left: Input Form */}
                    <section className="xl:col-span-7 min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-6 space-y-5">
                        {/* Dynamic Price Input */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <label htmlFor="price_per_kg" className="text-sm font-bold text-ink">
                                    Harga TBS Hari Ini (Rp / kg)
                                </label>
                                <span className="text-xs font-medium text-ink-muted tabular-nums">
                                    {formatIdr(preview.pricePerKg)} / kg
                                </span>
                            </div>

                            <div className="relative">
                                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-base font-bold text-ink-muted">
                                    Rp
                                </span>
                                <input
                                    id="price_per_kg"
                                    type="text"
                                    inputMode="numeric"
                                    value={draft.price_per_kg}
                                    onChange={(e) => updateField('price_per_kg', e.target.value.replace(/[^\d]/g, ''))}
                                    placeholder="2850"
                                    className="w-full h-13 rounded-xl border border-line bg-canvas pl-12 pr-14 text-xl font-bold tabular-nums text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                                />
                                <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-4 text-sm font-semibold text-ink-muted">
                                    / kg
                                </span>
                            </div>

                            {/* Quick Regional & Personal Price Reference Chips */}
                            {quickPriceChips.length > 0 && (
                                <div className="space-y-1.5">
                                    <p className="text-xs font-medium text-ink-muted">
                                        Isi cepat dari referensi / riwayat harga:
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {quickPriceChips.map((ref) => (
                                            <button
                                                key={ref.id}
                                                type="button"
                                                onClick={() => applyPricePreset(ref)}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-muted px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-palm hover:bg-palm-soft hover:text-palm transition-colors cursor-pointer"
                                            >
                                                <span className="truncate max-w-[140px]">
                                                    {ref.workspace_id ? ref.buyer_name || 'Riwayat' : ref.province}
                                                </span>
                                                <span className="tabular-nums text-palm font-bold">
                                                    {formatIdr(ref.price_per_kg)}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <hr className="border-line" />

                        {/* Core Weight & Sortation Inputs */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="gross_weight_kg" className="block text-sm font-bold text-ink">
                                    Berat Kotor / Bruto (kg)
                                </label>
                                <input
                                    id="gross_weight_kg"
                                    type="text"
                                    inputMode="decimal"
                                    value={draft.gross_weight_kg}
                                    onChange={(e) => updateField('gross_weight_kg', e.target.value)}
                                    placeholder="Contoh: 1500"
                                    className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-lg font-bold tabular-nums text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                                />
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="sortation_percent" className="block text-sm font-bold text-ink">
                                    Potongan Sortasi / Refaksi (%)
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        id="sortation_percent"
                                        type="text"
                                        inputMode="decimal"
                                        value={draft.sortation_percent}
                                        onChange={(e) => updateField('sortation_percent', e.target.value)}
                                        placeholder="3"
                                        className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-lg font-bold tabular-nums text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                                    />
                                    <div className="flex gap-1 shrink-0">
                                        {['0', '2', '3', '5'].map((pct) => (
                                            <button
                                                key={pct}
                                                type="button"
                                                onClick={() => updateField('sortation_percent', pct)}
                                                className={`h-12 w-10 rounded-xl border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                                                    draft.sortation_percent === pct
                                                        ? 'border-palm bg-palm text-white'
                                                        : 'border-line bg-surface-muted text-ink-muted hover:text-ink'
                                                }`}
                                            >
                                                {pct}%
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Date & Estate Row */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="harvest_date" className="block text-sm font-semibold text-ink">
                                    Tanggal Panen
                                </label>
                                <input
                                    id="harvest_date"
                                    type="date"
                                    value={draft.harvest_date}
                                    onChange={(e) => updateField('harvest_date', e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-semibold text-ink focus:border-palm focus:bg-surface focus:outline-none"
                                />
                            </div>

                            {auth.user && estates.length > 0 ? (
                                <div className="space-y-1.5 min-w-0">
                                    <label htmlFor="estate_id" className="block text-sm font-semibold text-ink">
                                        Lokasi Kebun / Blok
                                    </label>
                                    <select
                                        id="estate_id"
                                        value={draft.estate_id}
                                        onChange={(e) => updateField('estate_id', e.target.value)}
                                        className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-semibold text-ink focus:border-palm focus:bg-surface focus:outline-none"
                                    >
                                        {estates.map((estate) => (
                                            <option key={estate.id} value={estate.id}>
                                                {estate.name} ({formatNumberId(estate.area_hectares)} Ha)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            ) : (
                                <div className="space-y-1.5 min-w-0">
                                    <label htmlFor="buyer_ram_name" className="block text-sm font-semibold text-ink">
                                        Nama RAM / PKS (Opsional)
                                    </label>
                                    <input
                                        id="buyer_ram_name"
                                        type="text"
                                        value={draft.buyer_ram_name}
                                        onChange={(e) => updateField('buyer_ram_name', e.target.value)}
                                        placeholder="Contoh: RAM Berkah Jaya"
                                        className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:border-palm focus:bg-surface focus:outline-none"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Expandable Harvest Costs & Field Details */}
                        <div className="rounded-xl border border-line bg-canvas/70">
                            <button
                                type="button"
                                onClick={() => setShowAdvanced((v) => !v)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3.5 text-left text-sm font-bold text-ink cursor-pointer"
                            >
                                <span>
                                    Biaya Langsung Panen, Tara & BJR{' '}
                                    <span className="font-normal text-ink-muted">
                                        ({preview.harvestCostTotalIdr > 0 ? formatIdr(preview.harvestCostTotalIdr) : 'Opsional'})
                                    </span>
                                </span>
                                {showAdvanced ? (
                                    <ChevronUp className="h-4 w-4 text-ink-muted shrink-0" />
                                ) : (
                                    <ChevronDown className="h-4 w-4 text-ink-muted shrink-0" />
                                )}
                            </button>

                            {showAdvanced && (
                                <div className="border-t border-line p-4 space-y-4">
                                    {/* Tare, Bunches & RAM */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="space-y-1 min-w-0">
                                            <label htmlFor="tare_weight_kg" className="block text-xs font-semibold text-ink-muted">
                                                Potongan Tara (kg)
                                            </label>
                                            <input
                                                id="tare_weight_kg"
                                                type="text"
                                                inputMode="decimal"
                                                value={draft.tare_weight_kg}
                                                onChange={(e) => updateField('tare_weight_kg', e.target.value)}
                                                placeholder="0"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>

                                        <div className="space-y-1 min-w-0">
                                            <label htmlFor="bunch_count" className="block text-xs font-semibold text-ink-muted">
                                                Jumlah Janjang (untuk BJR)
                                            </label>
                                            <input
                                                id="bunch_count"
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.bunch_count}
                                                onChange={(e) => updateField('bunch_count', e.target.value.replace(/[^\d]/g, ''))}
                                                placeholder="Contoh: 95"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>

                                        {auth.user && (
                                            <div className="space-y-1 min-w-0">
                                                <label htmlFor="buyer_ram_name_adv" className="block text-xs font-semibold text-ink-muted">
                                                    Nama RAM / PKS
                                                </label>
                                                <input
                                                    id="buyer_ram_name_adv"
                                                    type="text"
                                                    value={draft.buyer_ram_name}
                                                    onChange={(e) => updateField('buyer_ram_name', e.target.value)}
                                                    placeholder="RAM Berkah"
                                                    className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm"
                                                />
                                            </div>
                                        )}
                                    </div>

                                    {/* Upah Panen */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                        <div className="sm:col-span-5 space-y-1 min-w-0">
                                            <label htmlFor="labor_rate" className="block text-xs font-semibold text-ink-muted">
                                                Upah Panen (Dodos/Egrek)
                                            </label>
                                            <input
                                                id="labor_rate"
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.labor_rate}
                                                onChange={(e) => updateField('labor_rate', e.target.value.replace(/[^\d]/g, ''))}
                                                placeholder="200"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1 min-w-0">
                                            <label htmlFor="labor_mode" className="block text-xs font-semibold text-ink-muted">
                                                Skema Upah
                                            </label>
                                            <select
                                                id="labor_mode"
                                                value={draft.labor_mode}
                                                onChange={(e) => updateField('labor_mode', e.target.value as LaborMode)}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-medium"
                                            >
                                                <option value="per_kg">Rp / kg Netto</option>
                                                <option value="per_bunch">Rp / Janjang</option>
                                                <option value="flat">Borongan (Rp)</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5">
                                            <span className="text-xs font-bold tabular-nums text-danger">
                                                -{formatIdr(preview.harvestLaborIdr)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Ongkos Langsir */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                        <div className="sm:col-span-5 space-y-1 min-w-0">
                                            <label htmlFor="langsir_rate" className="block text-xs font-semibold text-ink-muted">
                                                Ongkos Langsir (Kebun ke TPH)
                                            </label>
                                            <input
                                                id="langsir_rate"
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.langsir_rate}
                                                onChange={(e) => updateField('langsir_rate', e.target.value.replace(/[^\d]/g, ''))}
                                                placeholder="50"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1 min-w-0">
                                            <label htmlFor="langsir_mode" className="block text-xs font-semibold text-ink-muted">
                                                Satuan
                                            </label>
                                            <select
                                                id="langsir_mode"
                                                value={draft.langsir_mode}
                                                onChange={(e) => updateField('langsir_mode', e.target.value as SimpleCostMode)}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-medium"
                                            >
                                                <option value="per_kg">Rp / kg Netto</option>
                                                <option value="flat">Borongan (Rp)</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5">
                                            <span className="text-xs font-bold tabular-nums text-danger">
                                                -{formatIdr(preview.langsirIdr)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Muat & Angkut */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                        <div className="sm:col-span-5 space-y-1 min-w-0">
                                            <label htmlFor="transport_rate" className="block text-xs font-semibold text-ink-muted">
                                                Muat & Angkut Truk ke RAM
                                            </label>
                                            <input
                                                id="transport_rate"
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.transport_rate}
                                                onChange={(e) => updateField('transport_rate', e.target.value.replace(/[^\d]/g, ''))}
                                                placeholder="100"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1 min-w-0">
                                            <label htmlFor="transport_mode" className="block text-xs font-semibold text-ink-muted">
                                                Satuan
                                            </label>
                                            <select
                                                id="transport_mode"
                                                value={draft.transport_mode}
                                                onChange={(e) => updateField('transport_mode', e.target.value as SimpleCostMode)}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-medium"
                                            >
                                                <option value="per_kg">Rp / kg Netto</option>
                                                <option value="flat">Borongan (Rp)</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5">
                                            <span className="text-xs font-bold tabular-nums text-danger">
                                                -{formatIdr(preview.transportIdr)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Kasbon / Potongan Lain & Catatan */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1 min-w-0">
                                            <label htmlFor="other_deduction_idr" className="block text-xs font-semibold text-ink-muted">
                                                Potongan Lain / Kasbon RAM (Rp)
                                            </label>
                                            <input
                                                id="other_deduction_idr"
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.other_deduction_idr}
                                                onChange={(e) => updateField('other_deduction_idr', e.target.value.replace(/[^\d]/g, ''))}
                                                placeholder="0"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="space-y-1 min-w-0">
                                            <label htmlFor="notes" className="block text-xs font-semibold text-ink-muted">
                                                Catatan Panen
                                            </label>
                                            <input
                                                id="notes"
                                                type="text"
                                                value={draft.notes}
                                                onChange={(e) => updateField('notes', e.target.value)}
                                                placeholder="Misal: Rotasi 2, buah matang penuh"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Right: Focal Live Summary & Actions */}
                    <aside className="xl:col-span-5 min-w-0 xl:sticky xl:top-6 space-y-4">
                        <div className="rounded-2xl border border-line bg-surface overflow-hidden">
                            {/* Hero Result Strip */}
                            <div className={`px-5 py-5 ${preview.netRevenueIdr < 0 ? 'bg-danger-soft' : 'bg-palm text-white'}`}>
                                <p className={`text-xs font-semibold uppercase tracking-wider ${preview.netRevenueIdr < 0 ? 'text-danger' : 'text-white/80'}`}>
                                    Estimasi Hasil Bersih Diterima
                                </p>
                                <p className={`mt-1.5 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums break-words ${preview.netRevenueIdr < 0 ? 'text-danger' : 'text-white'}`}>
                                    {formatIdr(preview.netRevenueIdr)}
                                </p>
                                <div className={`mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium ${preview.netRevenueIdr < 0 ? 'text-danger/90' : 'text-white/85'}`}>
                                    <span className="tabular-nums">Netto: {formatKg(preview.netWeightKg)}</span>
                                    <span className="tabular-nums">Efektif: {formatIdr(preview.effectivePricePerKg)}/kg</span>
                                    {preview.bjrKg !== null && (
                                        <span className="tabular-nums">BJR: {formatNumberId(preview.bjrKg)} kg/jjg</span>
                                    )}
                                </div>
                            </div>

                            {/* Line Item Breakdown */}
                            <div className="p-5 space-y-3 text-sm">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-ink-muted">Berat Kotor (Bruto)</span>
                                    <span className="font-semibold tabular-nums">{formatKg(preview.grossWeightKg)}</span>
                                </div>
                                {preview.tareWeightKg > 0 && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-ink-muted">Potongan Tara</span>
                                        <span className="font-semibold tabular-nums text-danger">-{formatKg(preview.tareWeightKg)}</span>
                                    </div>
                                )}
                                {preview.sortationPercent > 0 && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-ink-muted">
                                            Sortasi ({formatNumberId(preview.sortationPercent)}%)
                                        </span>
                                        <span className="font-semibold tabular-nums text-danger">
                                            -{formatKg(preview.sortationWeightKg)}
                                        </span>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                                    <span className="font-semibold text-ink">Pendapatan Kotor TBS</span>
                                    <span className="font-bold tabular-nums text-ink">{formatIdr(preview.grossRevenueIdr)}</span>
                                </div>
                                {preview.harvestCostTotalIdr > 0 && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-ink-muted">Total Biaya & Potongan Panen</span>
                                        <span className="font-semibold tabular-nums text-danger">
                                            -{formatIdr(preview.harvestCostTotalIdr)}
                                        </span>
                                    </div>
                                )}

                                {/* Primary CTA */}
                                <div className="pt-3 space-y-2.5">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleSaveToLedger}
                                        className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 transition-colors cursor-pointer"
                                    >
                                        <Save className="h-4 w-4" />
                                        {saving
                                            ? 'Menyimpan...'
                                            : auth.user
                                              ? 'Simpan ke Buku Kas Kebun'
                                              : 'Simpan ke Buku Kas (Daftar Gratis)'}
                                    </button>

                                    <div className="grid grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={handleShareWhatsApp}
                                            className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-palm/30 bg-palm-soft px-3 text-xs sm:text-sm font-bold text-palm hover:bg-palm hover:text-white transition-colors cursor-pointer"
                                        >
                                            <MessageCircle className="h-4 w-4 shrink-0" />
                                            <span>Nota WA</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={handleCopyReceipt}
                                            className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-muted px-3 text-xs sm:text-sm font-bold text-ink hover:bg-line/50 transition-colors cursor-pointer"
                                        >
                                            {copied ? <Check className="h-4 w-4 text-palm shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
                                            <span>{copied ? 'Tersalin' : 'Salin Nota'}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {!auth.user && (
                            <div className="rounded-2xl border border-line bg-surface p-4 text-sm space-y-2">
                                <p className="font-bold text-ink">Ingin catat pupuk, upah & tahu laba rugi kebun?</p>
                                <p className="text-xs text-ink-muted leading-relaxed">
                                    Buat akun gratis untuk menyimpan riwayat panen, mengelola beberapa kebun, menghitung HPP per kg, dan unduh laporan Excel/CSV.
                                </p>
                                <div className="pt-1 flex flex-wrap gap-2">
                                    <Link
                                        href="/register"
                                        className="inline-flex h-10 items-center rounded-xl bg-palm px-4 text-xs font-bold text-white hover:bg-palm-hover"
                                    >
                                        Buat Buku Kas Gratis
                                    </Link>
                                    <Link
                                        href="/login"
                                        className="inline-flex h-10 items-center rounded-xl border border-line px-4 text-xs font-bold text-ink hover:bg-surface-muted"
                                    >
                                        Sudah Punya Akun
                                    </Link>
                                </div>
                            </div>
                        )}
                    </aside>
                </div>

                {/* Recent Harvests for Logged-in Users */}
                {auth.user && recentHarvests.length > 0 && (
                    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Panen Terakhir Tercatat</h2>
                            <Link href="/transactions" className="text-xs font-bold text-palm hover:underline">
                                Lihat Semua di Buku Kas →
                            </Link>
                        </div>

                        <div className="divide-y divide-line">
                            {recentHarvests.map((item) => (
                                <div key={item.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-bold text-ink">
                                                {formatDateId(item.harvest_date)}
                                            </span>
                                            {item.estate && (
                                                <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink-muted">
                                                    {item.estate.name}
                                                </span>
                                            )}
                                            {item.buyer_ram_name && (
                                                <span className="text-xs text-ink-muted truncate">• {item.buyer_ram_name}</span>
                                            )}
                                        </div>
                                        <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                                            Netto {formatKg(item.net_weight_kg)} @ {formatIdr(item.price_per_kg_snapshot)}/kg
                                            {item.harvest_cost_total_idr > 0 && ` • Biaya panen ${formatIdr(item.harvest_cost_total_idr)}`}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-3 shrink-0">
                                        <div className="text-right">
                                            <p className={`text-sm font-extrabold tabular-nums ${item.net_revenue_idr < 0 ? 'text-danger' : 'text-palm'}`}>
                                                {formatIdr(item.net_revenue_idr)}
                                            </p>
                                            <p className="text-[11px] text-ink-muted">Hasil bersih</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteHarvest(item.id)}
                                            title="Hapus catatan panen"
                                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </AppShell>
    );
}
