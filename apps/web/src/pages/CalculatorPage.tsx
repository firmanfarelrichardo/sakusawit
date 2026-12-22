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
    type LaborMode,
    type SimpleCostMode,
    todayIsoDate,
} from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    AlertTriangle,
    Camera,
    Check,
    ChevronDown,
    ChevronUp,
    Copy,
    MessageCircle,
    Printer,
    RotateCcw,
    Save,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react';
import { type ChangeEvent, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { localDb } from '@/db/localDb';
import {
    deleteHarvestLocal,
    getLastUsedPrice,
    recordHarvestLocal,
    setLastUsedPrice,
} from '@/db/localRepo';
import { ApiError, apiRequest } from '@/lib/apiClient';
import { isBluetoothPrintingSupported, printEscPosViaBluetooth } from '@/lib/bluetoothPrinter';
import { compressReceiptPhoto } from '@/lib/imageCompress';
import AppShell from '@/layouts/AppShell';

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

function parseDec(raw: string): number {
    const n = Number.parseFloat(raw.replace(',', '.').replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseIntVal(raw: string): number {
    const n = Number.parseInt(raw.replace(/[^\d]/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

function emptyDraft(defaultPrice: number, defaultEstateUuid: string): DraftState {
    return {
        estateUuid: defaultEstateUuid,
        harvestDate: todayIsoDate(),
        grossWeightKg: '',
        tareWeightKg: '',
        sortationPercent: '3',
        pricePerKg: String(defaultPrice),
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
    const priceRefs =
        useLiveQuery(
            () =>
                localDb.priceReferences
                    .filter((p) => !p.deletedAt)
                    .reverse()
                    .sortBy('effectiveDate'),
            [],
        ) ?? [];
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
    const [showAdvanced, setShowAdvanced] = useState(false);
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
            setDraft((prev) => ({ ...prev, pricePerKg: String(p) }));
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
                grossWeightKg: parseDec(draft.grossWeightKg),
                tareWeightKg: parseDec(draft.tareWeightKg),
                sortationPercent: parseDec(draft.sortationPercent),
                pricePerKg: parseIntVal(draft.pricePerKg),
                bunchCount: parseIntVal(draft.bunchCount) || null,
                laborMode: draft.laborMode,
                laborRate: parseIntVal(draft.laborRate),
                langsirMode: draft.langsirMode,
                langsirRate: parseIntVal(draft.langsirRate),
                transportMode: draft.transportMode,
                transportRate: parseIntVal(draft.transportRate),
                otherDeductionIdr: parseIntVal(draft.otherDeductionIdr),
            }),
        [draft],
    );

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

    const quickChips = useMemo(() => {
        const seen = new Set<string>();
        return priceRefs
            .filter((ref) => {
                const k = `${ref.isPublic ? ref.province : ref.buyerName}-${ref.pricePerKg}`;
                if (seen.has(k)) return false;
                seen.add(k);
                return true;
            })
            .slice(0, 7);
    }, [priceRefs]);

    const updateField = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
        setDraft((prev) => ({ ...prev, [key]: value }));
        if (key === 'pricePerKg') {
            const p = parseIntVal(String(value));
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
                laborRate: parseIntVal(draft.laborRate),
                langsirMode: draft.langsirMode,
                langsirRate: parseIntVal(draft.langsirRate),
                transportMode: draft.transportMode,
                transportRate: parseIntVal(draft.transportRate),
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

    const handleDeleteHarvest = async (clientUuid: string) => {
        if (!window.confirm('Hapus catatan panen ini beserta pemasukan & biaya terkait di Buku Kas?')) return;
        await deleteHarvestLocal(clientUuid);
        showFlash('success', 'Catatan panen dihapus.');
    };

    return (
        <AppShell>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-palm-soft px-3 py-1 text-xs font-semibold text-palm mb-2">
                            <Sparkles className="h-3.5 w-3.5" />
                            100% Offline-First — Web, PWA & Android APK
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Kalkulator Panen TBS Sawit
                        </h1>
                        <p className="text-sm text-ink-muted mt-1 max-w-2xl">
                            Hitung cepat berat bersih, sortasi, upah panen, dan langsung simpan ke Buku Kas kebun meski tanpa sinyal internet.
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

                {notice && (
                    <div className="flex items-center gap-2.5 rounded-2xl border border-amber-earth/30 bg-amber-soft px-4 py-3 text-sm font-medium text-amber-earth">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{notice}</span>
                    </div>
                )}

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Input Panel */}
                    <section className="xl:col-span-7 min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-6 space-y-5">
                        {/* Dynamic Price */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <label htmlFor="price_per_kg" className="text-sm font-bold text-ink">
                                    Harga TBS Hari Ini (Rp / kg)
                                </label>
                                <span className="text-xs font-medium text-ink-muted tabular-nums">
                                    {formatIdr(preview.pricePerKgSnapshot)} / kg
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
                                    value={draft.pricePerKg}
                                    onChange={(e) => updateField('pricePerKg', e.target.value.replace(/[^\d]/g, ''))}
                                    placeholder="2850"
                                    className="w-full h-13 rounded-xl border border-line bg-canvas pl-12 pr-14 text-xl font-bold tabular-nums text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                                />
                                <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-4 text-sm font-semibold text-ink-muted">
                                    / kg
                                </span>
                            </div>

                            {quickChips.length > 0 && (
                                <div className="space-y-1.5">
                                    <p className="text-xs font-medium text-ink-muted">
                                        Isi cepat referensi daerah / riwayat pribadi:
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {quickChips.map((ref) => (
                                            <button
                                                key={ref.clientUuid}
                                                type="button"
                                                onClick={() => {
                                                    updateField('pricePerKg', String(ref.pricePerKg));
                                                    if (ref.buyerName && !draft.buyerRamName) {
                                                        updateField('buyerRamName', ref.buyerName);
                                                    }
                                                }}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-muted px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-palm hover:bg-palm-soft hover:text-palm transition-colors cursor-pointer"
                                            >
                                                <span className="truncate max-w-[140px]">
                                                    {ref.isPublic ? ref.province : ref.buyerName || 'Riwayat'}
                                                </span>
                                                <span className="tabular-nums text-palm font-bold">
                                                    {formatIdr(ref.pricePerKg)}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <hr className="border-line" />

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
                                    onChange={(e) => updateField('grossWeightKg', e.target.value)}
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
                                        value={draft.sortationPercent}
                                        onChange={(e) => updateField('sortationPercent', e.target.value)}
                                        placeholder="3"
                                        className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-lg font-bold tabular-nums text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                                    />
                                    <div className="flex gap-1 shrink-0">
                                        {['0', '2', '3', '5'].map((pct) => (
                                            <button
                                                key={pct}
                                                type="button"
                                                onClick={() => updateField('sortationPercent', pct)}
                                                className={`h-12 w-10 rounded-xl border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                                                    draft.sortationPercent === pct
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
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-semibold text-ink"
                                />
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="estate_uuid" className="block text-sm font-semibold text-ink">
                                    Lokasi Kebun / Blok
                                </label>
                                <select
                                    id="estate_uuid"
                                    value={draft.estateUuid}
                                    onChange={(e) => updateField('estateUuid', e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-semibold text-ink"
                                >
                                    {estates.map((e) => (
                                        <option key={e.clientUuid} value={e.clientUuid}>
                                            {e.name} ({formatNumberId(e.areaHectares)} Ha)
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Expandable Harvest Direct Costs */}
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
                                                onChange={(e) => updateField('tareWeightKg', e.target.value)}
                                                placeholder="0"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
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
                                                onChange={(e) => updateField('bunchCount', e.target.value.replace(/[^\d]/g, ''))}
                                                placeholder="95"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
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
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm"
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
                                                onChange={(e) => updateField('laborRate', e.target.value.replace(/[^\d]/g, ''))}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Skema</label>
                                            <select
                                                value={draft.laborMode}
                                                onChange={(e) => updateField('laborMode', e.target.value as LaborMode)}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm"
                                            >
                                                <option value="per_kg">Rp / kg Netto</option>
                                                <option value="per_bunch">Rp / Janjang</option>
                                                <option value="flat">Borongan (Rp)</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5 text-xs font-bold tabular-nums text-danger">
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
                                                onChange={(e) => updateField('langsirRate', e.target.value.replace(/[^\d]/g, ''))}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Satuan</label>
                                            <select
                                                value={draft.langsirMode}
                                                onChange={(e) => updateField('langsirMode', e.target.value as SimpleCostMode)}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm"
                                            >
                                                <option value="per_kg">Rp / kg Netto</option>
                                                <option value="flat">Borongan (Rp)</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5 text-xs font-bold tabular-nums text-danger">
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
                                                onChange={(e) => updateField('transportRate', e.target.value.replace(/[^\d]/g, ''))}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="sm:col-span-4 space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Satuan</label>
                                            <select
                                                value={draft.transportMode}
                                                onChange={(e) => updateField('transportMode', e.target.value as SimpleCostMode)}
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm"
                                            >
                                                <option value="per_kg">Rp / kg Netto</option>
                                                <option value="flat">Borongan (Rp)</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-3 text-right pb-2.5 text-xs font-bold tabular-nums text-danger">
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
                                                onChange={(e) => updateField('otherDeductionIdr', e.target.value.replace(/[^\d]/g, ''))}
                                                placeholder="0"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="block text-xs font-semibold text-ink-muted">Catatan</label>
                                            <input
                                                type="text"
                                                value={draft.notes}
                                                onChange={(e) => updateField('notes', e.target.value)}
                                                placeholder="Rotasi 2, buah matang penuh"
                                                className="w-full h-11 rounded-xl border border-line bg-surface px-3 text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Focal Summary Card */}
                    <aside className="xl:col-span-5 min-w-0 xl:sticky xl:top-6 space-y-4">
                        <div className="rounded-2xl border border-line bg-surface overflow-hidden">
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
                                        <span className="text-ink-muted">Sortasi ({formatNumberId(preview.sortationPercent)}%)</span>
                                        <span className="font-semibold tabular-nums text-danger">-{formatKg(preview.sortationWeightKg)}</span>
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

                                <div className="pt-3 space-y-2.5">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleSave}
                                        className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 transition-colors cursor-pointer"
                                    >
                                        <Save className="h-4 w-4" />
                                        {saving ? 'Menyimpan...' : 'Simpan ke Buku Kas'}
                                    </button>

                                    <div className="grid grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => void handleShareWhatsApp()}
                                            className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-palm/30 bg-palm-soft px-3 text-xs sm:text-sm font-bold text-palm hover:bg-palm hover:text-white transition-colors cursor-pointer"
                                        >
                                            <MessageCircle className="h-4 w-4 shrink-0" />
                                            <span>Nota WA</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => void handleCopy()}
                                            className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-muted px-3 text-xs sm:text-sm font-bold text-ink hover:bg-line/50 transition-colors cursor-pointer"
                                        >
                                            {copied ? <Check className="h-4 w-4 text-palm shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
                                            <span>{copied ? 'Tersalin' : 'Salin Nota'}</span>
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setShowThermalModal(true)}
                                            className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs sm:text-sm font-bold text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                                        >
                                            <Printer className="h-4 w-4 shrink-0 text-palm" />
                                            <span>Struk 58mm</span>
                                        </button>

                                        <label className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs sm:text-sm font-bold text-ink hover:bg-surface-muted transition-colors cursor-pointer">
                                            <Camera className="h-4 w-4 shrink-0 text-palm" />
                                            <span className="truncate">{uploadingPhoto ? 'Proses...' : 'Foto Nota'}</span>
                                            <input
                                                type="file"
                                                accept="image/jpeg,image/webp,image/png"
                                                capture="environment"
                                                onChange={(e) => void handleReceiptPhotoUpload(e)}
                                                className="sr-only"
                                            />
                                        </label>
                                    </div>
                                    {uploadedPhotoKey && (
                                        <p className="text-[11px] font-medium text-palm truncate">
                                            Lampiran nota tersimpan: {uploadedPhotoKey}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {!user && (
                            <div className="rounded-2xl border border-line bg-surface p-4 text-sm space-y-2">
                                <p className="font-bold text-ink">Buku Kas jalan 100% offline — mau backup ke Cloud?</p>
                                <p className="text-xs text-ink-muted leading-relaxed">
                                    Semua catatan di perangkat ini bisa otomatis disinkronkan ke akun SaaS gratis agar aman jika ganti HP.
                                </p>
                                <div className="pt-1 flex flex-wrap gap-2">
                                    <Link
                                        to="/register"
                                        className="inline-flex h-10 items-center rounded-xl bg-palm px-4 text-xs font-bold text-white hover:bg-palm-hover"
                                    >
                                        Daftar Backup Gratis
                                    </Link>
                                    <Link
                                        to="/login"
                                        className="inline-flex h-10 items-center rounded-xl border border-line px-4 text-xs font-bold text-ink hover:bg-surface-muted"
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
                    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-ink">Panen Terakhir Tercatat</h2>
                            <Link to="/transactions" className="text-xs font-bold text-palm hover:underline">
                                Lihat Semua di Buku Kas →
                            </Link>
                        </div>

                        <div className="divide-y divide-line">
                            {recentHarvests.map((item) => (
                                <div key={item.clientUuid} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-bold text-ink">
                                                {formatDateId(item.harvestDate)}
                                            </span>
                                            {item.estateUuid && estateMap.has(item.estateUuid) && (
                                                <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink-muted">
                                                    {estateMap.get(item.estateUuid)}
                                                </span>
                                            )}
                                            {item.syncStatus === 'pending' && (
                                                <span className="rounded-md bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-amber-earth">
                                                    Lokal
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                                            Netto {formatKg(item.netWeightKg)} @ {formatIdr(item.pricePerKgSnapshot)}/kg
                                            {item.harvestCostTotalIdr > 0 && ` • Biaya ${formatIdr(item.harvestCostTotalIdr)}`}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <div className="text-right">
                                            <p className={`text-sm font-extrabold tabular-nums ${item.netRevenueIdr < 0 ? 'text-danger' : 'text-palm'}`}>
                                                {formatIdr(item.netRevenueIdr)}
                                            </p>
                                            <p className="text-[11px] text-ink-muted">Hasil bersih</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => void handleDeleteHarvest(item.clientUuid)}
                                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                                            title="Hapus panen"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
                {showThermalModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <div className="w-[calc(100vw-2rem)] max-w-sm max-h-[90dvh] flex flex-col rounded-2xl border border-line bg-surface shadow-xl">
                            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                                <h2 className="text-sm font-bold text-ink">Preview Struk Thermal 58mm</h2>
                                <button
                                    type="button"
                                    onClick={() => setShowThermalModal(false)}
                                    className="p-1.5 rounded-lg text-ink-muted hover:bg-surface-muted cursor-pointer"
                                    aria-label="Tutup preview struk"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="overflow-y-auto p-4">
                                <pre className="rounded-xl border border-line bg-canvas p-3 text-[11px] leading-relaxed font-mono text-ink overflow-x-auto whitespace-pre">
                                    {thermalLines.join('\n')}
                                </pre>
                            </div>
                            <div className="flex flex-wrap gap-2 border-t border-line p-4">
                                <button
                                    type="button"
                                    disabled={printingBt}
                                    onClick={() => void handleBluetoothPrint()}
                                    className="flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-palm px-3 text-xs sm:text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 cursor-pointer"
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
                                    onClick={() => window.print()}
                                    className="h-11 inline-flex items-center justify-center rounded-xl border border-line px-4 text-xs sm:text-sm font-bold text-ink hover:bg-surface-muted cursor-pointer"
                                >
                                    Cetak Browser
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </AppShell>
    );
}
