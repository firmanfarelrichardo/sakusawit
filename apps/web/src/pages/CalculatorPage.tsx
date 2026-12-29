import { Share } from '@capacitor/share';
import {
    buildEscPosReceiptBytes,
    buildEscPosReceiptLines,
    buildWhatsAppReceiptText,
    calculateTbsHarvest,
    formatDateId,
    formatIdr,
    formatKg,
    formatNumberId,
    generateUuid,
    type HarvestInput,
    type LaborMode,
    type SimpleCostMode,
    todayIsoDate,
} from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    AlertTriangle,
    ArrowUpRight,
    Camera,
    Check,
    ChevronDown,
    ChevronUp,
    Copy,
    MessageCircle,
    Pencil,
    Printer,
    RotateCcw,
    Save,
    Trash2,
    X,
} from 'lucide-react';
import { type ChangeEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { EditHarvestModal } from '@/components/EditHarvestModal';
import { GlassSelect } from '@/components/GlassSelect';
import { useAuth } from '@/context/AuthContext';
import { type LocalHarvest, localDb } from '@/db/localDb';
import {
    deleteHarvestLocal,
    getLastUsedPrice,
    recordHarvestLocal,
    setLastUsedPrice,
    updateHarvestLocal,
} from '@/db/localRepo';
import { ApiError, apiRequest } from '@/lib/apiClient';
import {
    formatDecimalInput,
    formatIntegerInput,
    parseDecimalInput,
    parseIntegerInput,
} from '@/lib/numberInput';
import { isBluetoothPrintingSupported, printEscPosViaBluetooth } from '@/lib/bluetoothPrinter';
import { compressReceiptPhoto } from '@/lib/imageCompress';

interface DraftState {
    estateUuid: string;
    harvestDate: string;
    grossWeightKg: string;
    tareWeightKg: string;
    sortationPercent: string;
    pricePerKg: string;
    bunchCount: string;
    laborMode: LaborMode;
    laborRate: string;
    langsirMode: SimpleCostMode;
    langsirRate: string;
    transportMode: SimpleCostMode;
    transportRate: string;
    otherDeductionIdr: string;
    buyerRamName: string;
    notes: string;
}

function emptyDraft(defaultPrice: number, defaultEstateUuid: string): DraftState {
    return {
        estateUuid: defaultEstateUuid,
        harvestDate: todayIsoDate(),
        grossWeightKg: '',
        tareWeightKg: '',
        sortationPercent: '3',
        pricePerKg: defaultPrice > 0 ? formatIntegerInput(String(defaultPrice)) : '',
        bunchCount: '',
        laborMode: 'per_kg',
        laborRate: '200',
        langsirMode: 'per_kg',
        langsirRate: '50',
        transportMode: 'per_kg',
        transportRate: '100',
        otherDeductionIdr: '',
        buyerRamName: '',
        notes: '',
    };
}

export default function CalculatorPage() {
    const { user, accessToken, isOnline, showFlash } = useAuth();

    const estates =
        useLiveQuery(() => localDb.estates.filter((e) => !e.deletedAt && e.isActive).sortBy('name'), []) ?? [];
    const recentHarvests =
        useLiveQuery(
            () =>
                localDb.harvests
                    .filter((h) => !h.deletedAt)
                    .reverse()
                    .sortBy('harvestDate')
                    .then((rows) => rows.slice(0, 5)),
            [],
        ) ?? [];

    const [draft, setDraft] = useState<DraftState>(() => emptyDraft(3000, ''));
    const [enableDirectCosts, setEnableDirectCosts] = useState<boolean>(() => {
        try {
            const saved = window.localStorage.getItem('saku_enable_direct_costs');
            return saved === null ? true : saved === 'true';
        } catch {
            return true;
        }
    });
    const [showAdvanced, setShowAdvanced] = useState(false);

    const toggleDirectCosts = () => {
        setEnableDirectCosts((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem('saku_enable_direct_costs', String(next));
            } catch {
                // ignore storage errors
            }
            if (!next) setShowAdvanced(false);
            return next;
        });
    };
    const [copied, setCopied] = useState(false);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [idempotencyKey, setIdempotencyKey] = useState(() => generateUuid());
    const [showThermalModal, setShowThermalModal] = useState(false);
    const [printingBt, setPrintingBt] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [uploadedPhotoKey, setUploadedPhotoKey] = useState<string | null>(null);

    useEffect(() => {
        void getLastUsedPrice().then((p) => {
            setDraft((prev) => ({ ...prev, pricePerKg: formatIntegerInput(String(p)) }));
        });
    }, []);

    useEffect(() => {
        if (!draft.estateUuid && estates.length > 0) {
            setDraft((prev) => ({ ...prev, estateUuid: estates[0].clientUuid }));
        }
    }, [estates, draft.estateUuid]);

    const estateMap = useMemo(() => new Map(estates.map((e) => [e.clientUuid, e.name])), [estates]);

    const preview = useMemo(
        () =>
            calculateTbsHarvest({
                grossWeightKg: parseDecimalInput(draft.grossWeightKg),
                tareWeightKg: enableDirectCosts ? parseDecimalInput(draft.tareWeightKg) : 0,
                sortationPercent: parseDecimalInput(draft.sortationPercent),
                pricePerKg: parseIntegerInput(draft.pricePerKg),
                bunchCount: enableDirectCosts ? parseIntegerInput(draft.bunchCount) || null : null,
                laborMode: draft.laborMode,
                laborRate: enableDirectCosts ? parseIntegerInput(draft.laborRate) : 0,
                langsirMode: draft.langsirMode,
                langsirRate: enableDirectCosts ? parseIntegerInput(draft.langsirRate) : 0,
                transportMode: draft.transportMode,
                transportRate: enableDirectCosts ? parseIntegerInput(draft.transportRate) : 0,
                otherDeductionIdr: enableDirectCosts ? parseIntegerInput(draft.otherDeductionIdr) : 0,
            }),
        [draft, enableDirectCosts],
    );

    const compositionSegments = useMemo(() => {
        const gross = preview.grossRevenueIdr;
        if (gross <= 0) {
            return [
                { key: 'net', pct: 68, color: 'bg-[#d8f86b]', label: 'Bersih' },
                { key: 'labor', pct: 16, color: 'bg-[#9ae5bc]', label: 'Upah' },
                { key: 'logistics', pct: 11, color: 'bg-[#b9d8ff]', label: 'Angkut' },
                { key: 'other', pct: 5, color: 'bg-[#f8c6b8]', label: 'Potongan' },
            ];
        }
        const netSafe = Math.max(0, preview.netRevenueIdr);
        const logistics = preview.langsirIdr + preview.transportIdr;
        const total = Math.max(1, netSafe + preview.harvestLaborIdr + logistics + preview.otherDeductionIdr);
        return [
            { key: 'net', pct: Math.round((netSafe / total) * 100), color: 'bg-[#d8f86b]', label: 'Bersih' },
            {
                key: 'labor',
                pct: Math.round((preview.harvestLaborIdr / total) * 100),
                color: 'bg-[#9ae5bc]',
                label: 'Upah',
            },
            {
                key: 'logistics',
                pct: Math.round((logistics / total) * 100),
                color: 'bg-[#b9d8ff]',
                label: 'Angkut',
            },
            {
                key: 'other',
                pct: Math.round((preview.otherDeductionIdr / total) * 100),
                color: 'bg-[#f8c6b8]',
                label: 'Potongan',
            },
        ].filter((s) => s.pct > 0);
    }, [preview]);

    const receiptParams = useMemo(
        () => ({
            harvestDate: draft.harvestDate,
            estateName: draft.estateUuid ? estateMap.get(draft.estateUuid) : null,
            buyerRamName: draft.buyerRamName,
            notes: draft.notes,
            result: preview,
        }),
        [draft, estateMap, preview],
    );

    const receiptText = useMemo(() => buildWhatsAppReceiptText(receiptParams), [receiptParams]);
    const thermalLines = useMemo(() => buildEscPosReceiptLines(receiptParams, 32), [receiptParams]);

    const handleBrowserPrint = () => {
        const heightMm = Math.max(80, Math.ceil(thermalLines.length * 4.0 + 14));
        const styleEl = document.createElement('style');
        styleEl.id = 'saku-receipt-page-style';
        styleEl.textContent = `@page { size: 58mm ${heightMm}mm; margin: 1.5mm; }`;
        document.head.appendChild(styleEl);
        document.body.classList.add('printing-receipt');

        const cleanup = () => {
            document.body.classList.remove('printing-receipt');
            document.getElementById('saku-receipt-page-style')?.remove();
            window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
        window.setTimeout(cleanup, 1500);
    };

    const handleBluetoothPrint = async () => {
        setPrintingBt(true);
        try {
            const bytes = buildEscPosReceiptBytes(receiptParams, 32);
            await printEscPosViaBluetooth(bytes);
            showFlash('success', 'Struk 58mm berhasil dikirim ke printer Bluetooth.');
        } catch (err) {
            showFlash('error', err instanceof Error ? err.message : 'Gagal mencetak via Bluetooth.');
        } finally {
            setPrintingBt(false);
        }
    };

    const handleReceiptPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setUploadingPhoto(true);
        try {
            const compressed = await compressReceiptPhoto(file);
            if (accessToken && isOnline) {
                const res = await apiRequest<{ data: { storageKey: string } }>('/attachments', {
                    method: 'POST',
                    token: accessToken,
                    body: {
                        mimeType: compressed.mimeType,
                        base64Data: compressed.base64Data,
                    },
                });
                setUploadedPhotoKey(res.data.storageKey);
                showFlash(
                    'success',
                    `Foto nota RAM terkompresi (${Math.round(compressed.sizeBytes / 1024)} KB) berhasil diunggah.`,
                );
            } else {
                setUploadedPhotoKey(`lokal-${Math.round(compressed.sizeBytes / 1024)}kb.jpg`);
                showFlash(
                    'success',
                    `Foto nota siap (${Math.round(compressed.sizeBytes / 1024)} KB). Masuk & online untuk unggah cloud.`,
                );
            }
        } catch (err) {
            showFlash('error', err instanceof ApiError || err instanceof Error ? err.message : 'Gagal memproses foto.');
        } finally {
            setUploadingPhoto(false);
        }
    };

    const updateField = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
        setDraft((prev) => ({ ...prev, [key]: value }));
        if (key === 'pricePerKg') {
            const p = parseIntegerInput(String(value));
            if (p > 0) void setLastUsedPrice(p);
        }
        setNotice(null);
    };

    const handleReset = () => {
        setIdempotencyKey(generateUuid());
        setDraft(emptyDraft(preview.pricePerKgSnapshot || 3000, estates[0]?.clientUuid ?? ''));
        setNotice(null);
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(receiptText);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            setNotice('Gagal menyalin otomatis. Gunakan tombol Nota WA.');
        }
    };

    const handleShareWhatsApp = async () => {
        try {
            const canNativeShare = await Share.canShare();
            if (canNativeShare.value && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
                await Share.share({
                    title: 'Nota Panen Sawit (TBS)',
                    text: receiptText,
                    dialogTitle: 'Kirim Nota Panen',
                });
                return;
            }
        } catch {
            // Fall through to WhatsApp web URL
        }
        window.open(`https://wa.me/?text=${encodeURIComponent(receiptText)}`, '_blank', 'noopener,noreferrer');
    };

    const handleSave = async () => {
        if (preview.grossWeightKg <= 0) {
            setNotice('Masukkan berat kotor (Bruto kg) terlebih dahulu sebelum menyimpan.');
            return;
        }

        setSaving(true);
        try {
            await recordHarvestLocal({
                idempotencyKey,
                estateUuid: draft.estateUuid || null,
                harvestDate: draft.harvestDate || todayIsoDate(),
                grossWeightKg: preview.grossWeightKg,
                tareWeightKg: preview.tareWeightKg,
                sortationPercent: preview.sortationPercent,
                pricePerKg: preview.pricePerKgSnapshot,
                bunchCount: preview.bunchCount,
                laborMode: draft.laborMode,
                laborRate: enableDirectCosts ? parseIntegerInput(draft.laborRate) : 0,
                langsirMode: draft.langsirMode,
                langsirRate: enableDirectCosts ? parseIntegerInput(draft.langsirRate) : 0,
                transportMode: draft.transportMode,
                transportRate: enableDirectCosts ? parseIntegerInput(draft.transportRate) : 0,
                otherDeductionIdr: preview.otherDeductionIdr,
                buyerRamName: draft.buyerRamName.trim() || null,
                notes: draft.notes.trim() || null,
            });

            setIdempotencyKey(generateUuid());
            setDraft((prev) => ({
                ...prev,
                grossWeightKg: '',
                tareWeightKg: '',
                bunchCount: '',
                otherDeductionIdr: '',
                notes: '',
            }));
            showFlash(
                'success',
                user
                    ? 'Hasil panen tersimpan ke Buku Kas lokal & sedang disinkronkan ke cloud.'
                    : 'Hasil panen tersimpan ke Buku Kas lokal perangkat (100% offline). Daftar akun kapan saja untuk backup cloud.',
            );
        } finally {
            setSaving(false);
        }
    };

    const [pendingDeleteHarvestUuid, setPendingDeleteHarvestUuid] = useState<string | null>(null);
    const [editingHarvest, setEditingHarvest] = useState<LocalHarvest | null>(null);

    const handleDeleteHarvest = (clientUuid: string) => {
        setPendingDeleteHarvestUuid(clientUuid);
    };

    const handleSaveHarvestEdit = async (clientUuid: string, input: HarvestInput) => {
        await updateHarvestLocal(clientUuid, input);
        showFlash('success', 'Riwayat panen TBS & arus kas terkait berhasil diperbarui.');
    };

    return (
        <div className="space-y-6">
                {/* Page Header */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Kalkulator Panen TBS
                        </h1>
                        <p className="text-sm text-ink-muted mt-1 max-w-2xl">
                            Hitung berat bersih, potongan sortasi, dan upah panen, lalu simpan ke Buku Kas.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={handleReset}
                        className="btn-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-ink-muted hover:text-ink cursor-pointer"
                    >
                        <RotateCcw className="h-4 w-4" strokeWidth={1.85} />
                        Reset
                    </button>
                </div>

                {notice && (
                    <div className="animate-pop-in glass-card rounded-2xl border-amber-earth/25 bg-amber-soft/85 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-amber-earth">
                        <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                        <span>{notice}</span>
                    </div>
                )}

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Input Panel (Left 7 cols) */}
                    <section className="animate-card-in stagger-1 xl:col-span-7 min-w-0 glass-card rounded-[28px] p-5 sm:p-6 space-y-5">
                        {/* Dynamic Price */}
                        <div className="space-y-3">
                            <label htmlFor="price_per_kg" className="block text-sm font-bold text-ink">
                                Harga TBS Hari Ini (Rp / kg)
                            </label>

                            <div className="relative">
                                <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-4 text-base font-bold text-ink-muted">
                                    Rp
                                </span>
                                <input
                                    id="price_per_kg"
                                    type="text"
                                    inputMode="numeric"
                                    value={draft.pricePerKg}
                                    onChange={(e) => updateField('pricePerKg', formatIntegerInput(e.target.value))}
                                    placeholder="2.850"
                                    className="glass-input w-full h-14 rounded-2xl pl-12 pr-14 text-2xl font-bold font-num"
                                />
                                <span className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center pr-4 text-sm font-semibold text-ink-muted">
                                    / kg
                                </span>
                            </div>
                        </div>

                        <div className="h-px bg-line" />

                        {/* Gross Weight & Sortation */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="gross_weight_kg" className="block text-sm font-bold text-ink">
                                    Berat Kotor / Bruto (kg)
                                </label>
                                <input
                                    id="gross_weight_kg"
                                    type="text"
                                    inputMode="decimal"
                                    value={draft.grossWeightKg}
                                    onChange={(e) => updateField('grossWeightKg', formatDecimalInput(e.target.value))}
                                    placeholder="Contoh: 1.500"
                                    className="glass-input w-full h-12 rounded-2xl px-4 text-lg font-bold font-num"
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
                                        value={draft.sortationPercent}
                                        onChange={(e) => updateField('sortationPercent', e.target.value)}
                                        placeholder="3"
                                        className="glass-input w-full h-12 rounded-2xl px-4 text-lg font-bold font-num"
                                    />
                                    <div className="glass-inset rounded-full p-1 flex gap-0.5 shrink-0">
                                        {['0', '2', '3', '5'].map((pct) => (
                                            <button
                                                key={pct}
                                                type="button"
                                                onClick={() => updateField('sortationPercent', pct)}
                                                className={`h-10 w-10 rounded-full text-xs font-bold font-num transition-all cursor-pointer ${
                                                    draft.sortationPercent === pct
                                                        ? 'btn-ink-pill'
                                                        : 'text-ink-muted hover:text-ink hover:bg-white/50 dark:hover:bg-white/10'
                                                }`}
                                            >
                                                {pct}%
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Date & Estate */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="harvest_date" className="block text-sm font-semibold text-ink">
                                    Tanggal Panen
                                </label>
                                <input
                                    id="harvest_date"
                                    type="date"
                                    value={draft.harvestDate}
                                    onChange={(e) => updateField('harvestDate', e.target.value)}
                                    className="glass-input w-full h-12 rounded-2xl px-3.5 text-sm font-semibold"
                                />
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="estate_uuid" className="block text-sm font-semibold text-ink">
                                    Lokasi Kebun / Blok
                                </label>
                                <GlassSelect
                                    id="estate_uuid"
                                    value={draft.estateUuid}
                                    onChange={(val) => updateField('estateUuid', val)}
                                    className="h-12 rounded-2xl font-semibold"
                                    options={estates.map((e) => ({
                                        value: e.clientUuid,
                                        label: e.name,
                                        description: `${formatNumberId(e.areaHectares)} Ha`,
                                    }))}
                                />
                            </div>
                        </div>

                        {/* Expandable Harvest Direct Costs with Enable/Disable Toggle */}
                        <div className="glass-inset rounded-3xl overflow-hidden">
                            <div className="flex items-center justify-between gap-2 px-4 py-3 min-h-[52px]">
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (!enableDirectCosts) {
                                            toggleDirectCosts();
                                            setShowAdvanced(true);
                                            return;
                                        }
                                        setShowAdvanced((v) => !v);
                                    }}
                                    className="flex-1 min-w-0 text-left text-sm font-bold text-ink hover:opacity-85 transition-opacity cursor-pointer py-1"
                                >
                                    <span className={enableDirectCosts ? '' : 'opacity-60'}>
                                        Biaya Langsung Panen, Tara & BJR{' '}
                                    </span>
                                    <span className="font-semibold text-ink-muted font-num">
                                        (
                                        {!enableDirectCosts
                                            ? 'Nonaktif'
                                            : preview.harvestCostTotalIdr > 0
                                              ? formatIdr(preview.harvestCostTotalIdr)
                                              : 'Opsional'}
                                        )
                                    </span>
                                </button>

                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={enableDirectCosts}
                                        aria-label="Aktifkan atau nonaktifkan Biaya Langsung Panen, Tara dan BJR"
                                        onClick={toggleDirectCosts}
                                        className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors cursor-pointer ${
                                            enableDirectCosts
                                                ? 'bg-palm border-palm/40'
                                                : 'bg-black/15 dark:bg-white/15 border-line'
                                        }`}
                                    >
                                        <span
                                            className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                                                enableDirectCosts ? 'translate-x-6' : 'translate-x-1'
                                            }`}
                                        />
                                    </button>

                                    <button
                                        type="button"
                                        disabled={!enableDirectCosts}
                                        onClick={() => setShowAdvanced((v) => !v)}
                                        aria-label={showAdvanced ? 'Tutup rincian biaya' : 'Buka rincian biaya'}
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/75 dark:bg-white/10 text-ink-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                    >
                                        {showAdvanced && enableDirectCosts ? (
                                            <ChevronUp className="h-4 w-4" />
                                        ) : (
                                            <ChevronDown className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            {showAdvanced && enableDirectCosts && (
                                <div className="animate-pop-in border-t border-line p-4 space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="space-y-1 min-w-0">
                                            <label htmlFor="tare_weight_kg" className="block text-xs font-semibold text-ink-muted">
                                                Potongan Tara (kg)
                                            </label>
                                            <input
                                                id="tare_weight_kg"
                                                type="text"
                                                inputMode="decimal"
                                                value={draft.tareWeightKg}
                                                onChange={(e) => updateField('tareWeightKg', formatDecimalInput(e.target.value))}
                                                placeholder="0"
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm font-semibold font-num"
                                            />
                                        </div>

                                        <div className="space-y-1 min-w-0">
                                            <label htmlFor="bunch_count" className="block text-xs font-semibold text-ink-muted">
                                                Jumlah Janjang (BJR)
                                            </label>
                                            <input
                                                id="bunch_count"
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.bunchCount}
                                                onChange={(e) => updateField('bunchCount', formatIntegerInput(e.target.value))}
                                                placeholder="95"
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm font-semibold font-num"
                                            />
                                        </div>

                                        <div className="space-y-1 min-w-0">
                                            <label htmlFor="buyer_ram_name" className="block text-xs font-semibold text-ink-muted">
                                                Nama RAM / PKS
                                            </label>
                                            <input
                                                id="buyer_ram_name"
                                                type="text"
                                                value={draft.buyerRamName}
                                                onChange={(e) => updateField('buyerRamName', e.target.value)}
                                                placeholder="RAM Berkah"
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm"
                                            />
                                        </div>
                                    </div>

                                    {/* Upah Panen */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                        <div className="sm:col-span-5 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">
                                                Upah Panen (Dodos/Egrek)
                                            </label>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.laborRate}
                                                onChange={(e) => updateField('laborRate', formatIntegerInput(e.target.value))}
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm font-semibold font-num"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Skema</label>
                                            <GlassSelect<LaborMode>
                                                value={draft.laborMode}
                                                onChange={(val) => updateField('laborMode', val)}
                                                className="h-11 rounded-xl"
                                                options={[
                                                    { value: 'per_kg', label: 'Rp / kg Netto' },
                                                    { value: 'per_bunch', label: 'Rp / Janjang' },
                                                    { value: 'flat', label: 'Borongan (Rp)' },
                                                ]}
                                            />
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5 text-xs font-bold font-num text-danger">
                                            -{formatIdr(preview.harvestLaborIdr)}
                                        </div>
                                    </div>

                                    {/* Langsir */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                        <div className="sm:col-span-5 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">
                                                Ongkos Langsir (Kebun → TPH)
                                            </label>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.langsirRate}
                                                onChange={(e) => updateField('langsirRate', formatIntegerInput(e.target.value))}
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm font-semibold font-num"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Satuan</label>
                                            <GlassSelect<SimpleCostMode>
                                                value={draft.langsirMode}
                                                onChange={(val) => updateField('langsirMode', val)}
                                                className="h-11 rounded-xl"
                                                options={[
                                                    { value: 'per_kg', label: 'Rp / kg Netto' },
                                                    { value: 'flat', label: 'Borongan (Rp)' },
                                                ]}
                                            />
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5 text-xs font-bold font-num text-danger">
                                            -{formatIdr(preview.langsirIdr)}
                                        </div>
                                    </div>

                                    {/* Muat & Angkut */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                        <div className="sm:col-span-5 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">
                                                Muat & Angkut Truk ke RAM
                                            </label>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.transportRate}
                                                onChange={(e) => updateField('transportRate', formatIntegerInput(e.target.value))}
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm font-semibold font-num"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Satuan</label>
                                            <GlassSelect<SimpleCostMode>
                                                value={draft.transportMode}
                                                onChange={(val) => updateField('transportMode', val)}
                                                className="h-11 rounded-xl"
                                                options={[
                                                    { value: 'per_kg', label: 'Rp / kg Netto' },
                                                    { value: 'flat', label: 'Borongan (Rp)' },
                                                ]}
                                            />
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5 text-xs font-bold font-num text-danger">
                                            -{formatIdr(preview.transportIdr)}
                                        </div>
                                    </div>

                                    {/* Kasbon & Notes */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">
                                                Potongan Lain / Kasbon RAM (Rp)
                                            </label>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={draft.otherDeductionIdr}
                                                onChange={(e) => updateField('otherDeductionIdr', formatIntegerInput(e.target.value))}
                                                placeholder="0"
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm font-semibold font-num"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Catatan</label>
                                            <input
                                                type="text"
                                                value={draft.notes}
                                                onChange={(e) => updateField('notes', e.target.value)}
                                                placeholder="Rotasi 2, buah matang penuh"
                                                className="glass-input w-full h-11 rounded-xl px-3 text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Focal Liquid Glass Hero Summary Card (Right 5 cols — Reference 1 Style) */}
                    <aside className="animate-card-in stagger-2 xl:col-span-5 min-w-0 xl:sticky xl:top-24 space-y-4">
                        <div className="glass-card rounded-[28px] overflow-hidden">
                            {/* Hero KPI Section */}
                            <div
                                className={`p-5 sm:p-6 space-y-4 ${
                                    preview.netRevenueIdr < 0
                                        ? 'bg-gradient-to-br from-danger-soft/55 via-white/25 to-amber-soft/35 dark:from-danger-soft/40 dark:via-transparent dark:to-amber-soft/20'
                                        : 'bg-gradient-to-br from-palm-soft/45 via-white/20 to-lime-soft/45 dark:from-white/[0.05] dark:via-transparent dark:to-white/[0.02]'
                                }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                                        Estimasi Hasil Bersih
                                    </span>
                                    {preview.netRevenueIdr < 0 && (
                                        <span className="rounded-full bg-danger px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white dark:text-[#28090C] shadow-xs">
                                            Kasbon Melebihi Hasil
                                        </span>
                                    )}
                                </div>

                                <p
                                    className={`text-3xl sm:text-4xl font-extrabold tracking-tight font-num break-words leading-none ${
                                        preview.netRevenueIdr < 0 ? 'text-danger' : 'text-ink'
                                    }`}
                                >
                                    {formatIdr(preview.netRevenueIdr)}
                                </p>

                                {/* Trend & Agronomic Pills */}
                                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-num ${
                                            preview.netRevenueIdr < 0
                                                ? 'bg-danger-soft text-danger'
                                                : 'bg-palm-soft text-palm'
                                        }`}
                                    >
                                        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                                        {formatIdr(preview.effectivePricePerKg)}/kg efektif
                                    </span>
                                    <span className="glass-chip rounded-full px-3 py-1 text-ink font-num">
                                        Netto {formatKg(preview.netWeightKg)}
                                    </span>
                                    {preview.bjrKg !== null && (
                                        <span className="rounded-full bg-sky-soft/90 px-2.5 py-1 text-sky-ink font-num">
                                            BJR {formatNumberId(preview.bjrKg)} kg/jjg
                                        </span>
                                    )}
                                </div>

                                {/* Segmented Multi-Pastel Composition Bar (Reference 1) */}
                                <div className="space-y-1.5 pt-1">
                                    <div className="flex h-2 w-full gap-1">
                                        {compositionSegments.map((seg) => (
                                            <div
                                                key={seg.key}
                                                className={`animate-bar-grow h-full rounded-full ${seg.color} transition-all duration-500 ease-out`}
                                                style={{ width: `${Math.max(seg.pct, 4)}%` }}
                                                title={`${seg.label}: ${seg.pct}%`}
                                            />
                                        ))}
                                    </div>
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-ink-muted">
                                        <span className="inline-flex items-center gap-1">
                                            <span className="h-2 w-2 rounded-full bg-[#d8f86b] ring-1 ring-ink/15" /> Bersih
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <span className="h-2 w-2 rounded-full bg-[#9ae5bc]" /> Upah
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <span className="h-2 w-2 rounded-full bg-[#b9d8ff]" /> Angkut
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <span className="h-2 w-2 rounded-full bg-[#f8c6b8]" /> Potongan
                                        </span>
                                    </div>
                                </div>

                                {/* 4-Circle Quick Action Row (Reference 1) */}
                                <div className="grid grid-cols-4 gap-2 pt-2">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleSave}
                                        className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-60"
                                    >
                                        <span className="btn-lime-accent flex h-12 w-12 items-center justify-center rounded-full">
                                            <Save className="h-5 w-5" strokeWidth={1.9} />
                                        </span>
                                        <span className="text-[11px] font-bold text-ink">
                                            {saving ? 'Simpan...' : 'Simpan'}
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => void handleShareWhatsApp()}
                                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                                    >
                                        <span className="btn-glass-pill flex h-12 w-12 items-center justify-center rounded-full text-palm">
                                            <MessageCircle className="h-5 w-5" strokeWidth={1.85} />
                                        </span>
                                        <span className="text-[11px] font-bold text-ink">Nota WA</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => void handleCopy()}
                                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                                    >
                                        <span className="btn-glass-pill flex h-12 w-12 items-center justify-center rounded-full text-ink">
                                            {copied ? (
                                                <Check className="h-5 w-5 text-palm" strokeWidth={2} />
                                            ) : (
                                                <Copy className="h-5 w-5" strokeWidth={1.85} />
                                            )}
                                        </span>
                                        <span className="text-[11px] font-bold text-ink">
                                            {copied ? 'Tersalin' : 'Salin'}
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setShowThermalModal(true)}
                                        className="flex flex-col items-center gap-1.5 group cursor-pointer"
                                    >
                                        <span className="btn-glass-pill flex h-12 w-12 items-center justify-center rounded-full text-ink">
                                            <Printer className="h-5 w-5" strokeWidth={1.85} />
                                        </span>
                                        <span className="text-[11px] font-bold text-ink">Cetak Struk</span>
                                    </button>
                                </div>
                            </div>

                            {/* Detailed Breakdown */}
                            <div className="p-5 sm:p-6 space-y-3 text-sm border-t border-line">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-ink-muted">Berat Kotor (Bruto)</span>
                                    <span className="font-semibold font-num text-ink">{formatKg(preview.grossWeightKg)}</span>
                                </div>
                                {preview.tareWeightKg > 0 && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-ink-muted">Potongan Tara</span>
                                        <span className="font-semibold font-num text-danger">-{formatKg(preview.tareWeightKg)}</span>
                                    </div>
                                )}
                                {preview.sortationPercent > 0 && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-ink-muted">Sortasi ({formatNumberId(preview.sortationPercent)}%)</span>
                                        <span className="font-semibold font-num text-danger">-{formatKg(preview.sortationWeightKg)}</span>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-line">
                                    <span className="font-semibold text-ink">Pendapatan Kotor TBS</span>
                                    <span className="font-bold font-num text-ink">{formatIdr(preview.grossRevenueIdr)}</span>
                                </div>
                                {preview.harvestCostTotalIdr > 0 && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-ink-muted">Total Biaya & Potongan Panen</span>
                                        <span className="font-semibold font-num text-danger">
                                            -{formatIdr(preview.harvestCostTotalIdr)}
                                        </span>
                                    </div>
                                )}

                                {/* Primary Pill CTA & Receipt Photo */}
                                <div className="pt-3 space-y-2.5">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleSave}
                                        className="btn-primary-pill w-full h-12 inline-flex items-center justify-center gap-2 rounded-full px-5 text-sm font-bold disabled:opacity-60 cursor-pointer"
                                    >
                                        <Save className="h-4 w-4" strokeWidth={2} />
                                        {saving ? 'Menyimpan...' : 'Simpan ke Buku Kas'}
                                    </button>

                                    <label className="btn-glass-pill w-full h-11 inline-flex items-center justify-center gap-2 rounded-full px-4 text-xs font-bold text-ink cursor-pointer">
                                        <Camera className="h-4 w-4 shrink-0 text-palm" strokeWidth={1.85} />
                                        <span className="truncate">
                                            {uploadingPhoto ? 'Mengompresi Foto Nota...' : 'Lampirkan Foto Nota Timbang RAM'}
                                        </span>
                                        <input
                                            type="file"
                                            accept="image/jpeg,image/webp,image/png"
                                            capture="environment"
                                            onChange={(e) => void handleReceiptPhotoUpload(e)}
                                            className="sr-only"
                                        />
                                    </label>
                                    {uploadedPhotoKey && (
                                        <p className="text-[11px] font-semibold text-palm truncate text-center">
                                            Lampiran nota siap: {uploadedPhotoKey}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {!user && (
                            <div className="glass-card rounded-[24px] p-4 sm:p-5 text-sm space-y-2.5">
                                <p className="font-bold text-ink">Buku Kas jalan 100% offline — mau backup Cloud?</p>
                                <p className="text-xs text-ink-muted leading-relaxed">
                                    Catatan lokal di perangkat ini dapat otomatis tersinkron ke akun gratis agar aman saat ganti HP.
                                </p>
                                <div className="pt-1 flex flex-wrap gap-2">
                                    <Link
                                        to="/register"
                                        className="btn-primary-pill inline-flex h-10 items-center rounded-full px-4 text-xs font-bold"
                                    >
                                        Daftar Backup Gratis
                                    </Link>
                                    <Link
                                        to="/login"
                                        className="btn-glass-pill inline-flex h-10 items-center rounded-full px-4 text-xs font-bold"
                                    >
                                        Masuk Akun
                                    </Link>
                                </div>
                            </div>
                        )}
                    </aside>
                </div>

                {/* Recent Harvests (Local + Synced) */}
                {recentHarvests.length > 0 && (
                    <section className="animate-card-in stagger-3 glass-card rounded-[28px] p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Panen Terakhir Tercatat</h2>
                            <Link
                                to="/transactions"
                                className="glass-chip inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold text-palm"
                            >
                                Lihat Semua di Buku Kas →
                            </Link>
                        </div>

                        <div className="divide-y divide-line">
                            {recentHarvests.map((item) => (
                                <div
                                    key={item.clientUuid}
                                    className="py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-bold text-ink">
                                                {formatDateId(item.harvestDate)}
                                            </span>
                                            {item.estateUuid && estateMap.has(item.estateUuid) && (
                                                <span className="rounded-full bg-palm-soft/85 px-2.5 py-0.5 text-[11px] font-bold text-palm">
                                                    {estateMap.get(item.estateUuid)}
                                                </span>
                                            )}
                                            {item.syncStatus === 'pending' && (
                                                <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[11px] font-bold text-amber-earth">
                                                    Lokal
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-ink-muted mt-0.5 font-num break-words">
                                            Netto {formatKg(item.netWeightKg)} @ {formatIdr(item.pricePerKgSnapshot)}/kg
                                            {item.harvestCostTotalIdr > 0 && ` • Biaya ${formatIdr(item.harvestCostTotalIdr)}`}
                                        </p>
                                    </div>
                                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                        <div className="text-left sm:text-right">
                                            <p
                                                className={`text-sm font-extrabold font-num ${
                                                    item.netRevenueIdr < 0 ? 'text-danger' : 'text-palm'
                                                }`}
                                            >
                                                {formatIdr(item.netRevenueIdr)}
                                            </p>
                                            <p className="text-[11px] text-ink-muted">Hasil bersih</p>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => setEditingHarvest(item)}
                                                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-palm-soft hover:text-palm transition-colors cursor-pointer"
                                                title="Edit panen"
                                                aria-label="Edit panen"
                                            >
                                                <Pencil className="h-4 w-4" strokeWidth={1.85} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteHarvest(item.clientUuid)}
                                                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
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
                    </section>
                )}

                {/* Thermal 58mm Modal */}
                {showThermalModal &&
                    createPortal(
                        <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4">
                            <div className="animate-modal-in glass-card-strong w-[calc(100vw-2rem)] max-w-sm max-h-[90dvh] flex flex-col rounded-[28px] overflow-hidden">
                                <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
                                    <h2 className="text-sm font-bold text-ink">Cetak Struk</h2>
                                    <button
                                        type="button"
                                        onClick={() => setShowThermalModal(false)}
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-white/70 dark:hover:bg-white/10 cursor-pointer"
                                        aria-label="Tutup preview struk"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                                <div className="overflow-y-auto p-5 flex justify-center">
                                    <div className="w-fit max-w-full rounded-2xl border border-black/10 bg-[#FCFDFC] px-4 py-4 text-[#111827] shadow-sm overflow-x-auto">
                                        <pre className="font-mono text-[11px] sm:text-xs leading-[1.55] whitespace-pre m-0">
                                            {thermalLines.join('\n')}
                                        </pre>
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-2 border-t border-line p-4">
                                    <button
                                        type="button"
                                        disabled={printingBt}
                                        onClick={() => void handleBluetoothPrint()}
                                        className="btn-primary-pill flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-full px-4 text-xs sm:text-sm font-bold disabled:opacity-60 cursor-pointer"
                                    >
                                        <Printer className="h-4 w-4 shrink-0" />
                                        {printingBt
                                            ? 'Mencetak...'
                                            : isBluetoothPrintingSupported()
                                              ? 'Cetak Bluetooth'
                                              : 'Bluetooth (Android)'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleBrowserPrint}
                                        className="btn-glass-pill h-11 inline-flex items-center justify-center rounded-full px-4 text-xs sm:text-sm font-bold cursor-pointer"
                                    >
                                        Cetak Browser
                                    </button>
                                </div>
                            </div>
                        </div>,
                        document.body,
                    )}

                {showThermalModal &&
                    createPortal(
                        <div id="saku-receipt-print-sheet" className="hidden print:block">
                            <pre className="receipt-print-pre">{thermalLines.join('\n')}</pre>
                        </div>,
                        document.body,
                    )}

                <EditHarvestModal
                    harvest={editingHarvest}
                    estates={estates}
                    onClose={() => setEditingHarvest(null)}
                    onSave={handleSaveHarvestEdit}
                />

                <ConfirmDeleteModal
                    open={pendingDeleteHarvestUuid !== null}
                    title="Hapus Catatan Panen?"
                    description="Hapus catatan panen ini beserta pemasukan & biaya terkait di Buku Kas?"
                    onClose={() => setPendingDeleteHarvestUuid(null)}
                    onConfirm={async () => {
                        if (!pendingDeleteHarvestUuid) return;
                        await deleteHarvestLocal(pendingDeleteHarvestUuid);
                        showFlash('success', 'Catatan panen dihapus.');
                    }}
                />
            </div>
    );
}
