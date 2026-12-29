import {
    calculateTbsHarvest,
    formatIdr,
    formatKg,
    formatNumberId,
    type HarvestInput,
    type LaborMode,
    type SimpleCostMode,
} from '@sawit/shared';
import { Info, Pencil, Save, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlassSelect } from '@/components/GlassSelect';
import type { LocalEstate, LocalHarvest } from '@/db/localDb';
import {
    formatDecimalInput,
    formatIntegerInput,
    numberToDecimalInput,
    parseDecimalInput,
    parseIntegerInput,
} from '@/lib/numberInput';

interface EditHarvestModalProps {
    harvest: LocalHarvest | null;
    estates: LocalEstate[];
    linkedLedgerNotice?: boolean;
    onClose: () => void;
    onSave: (clientUuid: string, input: HarvestInput) => Promise<void>;
}

interface EditHarvestForm {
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

function buildInitialForm(harvest: LocalHarvest): EditHarvestForm {
    return {
        estateUuid: harvest.estateUuid ?? '',
        harvestDate: harvest.harvestDate,
        grossWeightKg: numberToDecimalInput(harvest.grossWeightKg),
        tareWeightKg: numberToDecimalInput(harvest.tareWeightKg),
        sortationPercent: numberToDecimalInput(harvest.sortationPercent),
        pricePerKg: harvest.pricePerKgSnapshot > 0 ? formatIntegerInput(String(harvest.pricePerKgSnapshot)) : '',
        bunchCount: harvest.bunchCount && harvest.bunchCount > 0 ? formatIntegerInput(String(harvest.bunchCount)) : '',
        laborMode: harvest.laborMode,
        laborRate: harvest.laborRate > 0 ? formatIntegerInput(String(harvest.laborRate)) : '',
        langsirMode: harvest.langsirMode,
        langsirRate: harvest.langsirRate > 0 ? formatIntegerInput(String(harvest.langsirRate)) : '',
        transportMode: harvest.transportMode,
        transportRate: harvest.transportRate > 0 ? formatIntegerInput(String(harvest.transportRate)) : '',
        otherDeductionIdr: harvest.otherDeductionIdr > 0 ? formatIntegerInput(String(harvest.otherDeductionIdr)) : '',
        buyerRamName: harvest.buyerRamName ?? '',
        notes: harvest.notes ?? '',
    };
}

export function EditHarvestModal({
    harvest,
    estates,
    linkedLedgerNotice = false,
    onClose,
    onSave,
}: EditHarvestModalProps) {
    const [form, setForm] = useState<EditHarvestForm>(() =>
        harvest ? buildInitialForm(harvest) : {
            estateUuid: '',
            harvestDate: '',
            grossWeightKg: '',
            tareWeightKg: '',
            sortationPercent: '',
            pricePerKg: '',
            bunchCount: '',
            laborMode: 'per_kg',
            laborRate: '',
            langsirMode: 'per_kg',
            langsirRate: '',
            transportMode: 'per_kg',
            transportRate: '',
            otherDeductionIdr: '',
            buyerRamName: '',
            notes: '',
        },
    );
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!harvest) return;
        setForm(buildInitialForm(harvest));
        setError(null);
    }, [harvest]);

    useEffect(() => {
        if (!harvest) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !saving) {
                onClose();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [harvest, saving, onClose]);

    const preview = useMemo(
        () =>
            calculateTbsHarvest({
                grossWeightKg: parseDecimalInput(form.grossWeightKg),
                tareWeightKg: parseDecimalInput(form.tareWeightKg),
                sortationPercent: parseDecimalInput(form.sortationPercent),
                pricePerKg: parseIntegerInput(form.pricePerKg),
                bunchCount: parseIntegerInput(form.bunchCount) || null,
                laborMode: form.laborMode,
                laborRate: parseIntegerInput(form.laborRate),
                langsirMode: form.langsirMode,
                langsirRate: parseIntegerInput(form.langsirRate),
                transportMode: form.transportMode,
                transportRate: parseIntegerInput(form.transportRate),
                otherDeductionIdr: parseIntegerInput(form.otherDeductionIdr),
            }),
        [form],
    );

    if (!harvest) return null;

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (preview.grossWeightKg <= 0) {
            setError('Berat kotor (Bruto kg) harus lebih dari 0.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(form.harvestDate)) {
            setError('Tanggal panen tidak valid.');
            return;
        }

        setSaving(true);
        setError(null);
        try {
            await onSave(harvest.clientUuid, {
                estateUuid: form.estateUuid || null,
                harvestDate: form.harvestDate,
                grossWeightKg: preview.grossWeightKg,
                tareWeightKg: preview.tareWeightKg,
                sortationPercent: preview.sortationPercent,
                pricePerKg: preview.pricePerKgSnapshot,
                bunchCount: preview.bunchCount,
                laborMode: form.laborMode,
                laborRate: parseIntegerInput(form.laborRate),
                langsirMode: form.langsirMode,
                langsirRate: parseIntegerInput(form.langsirRate),
                transportMode: form.transportMode,
                transportRate: parseIntegerInput(form.transportRate),
                otherDeductionIdr: preview.otherDeductionIdr,
                buyerRamName: form.buyerRamName.trim() || null,
                notes: form.notes.trim() || null,
            });
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan panen.');
        } finally {
            setSaving(false);
        }
    };

    const setField = <K extends keyof EditHarvestForm>(key: K, value: EditHarvestForm[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        setError(null);
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-sm"
            onClick={() => {
                if (!saving) onClose();
            }}
        >
            <form
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-harvest-title"
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => void handleSubmit(e)}
                className="w-[calc(100vw-1.5rem)] sm:w-full max-w-2xl max-h-[90dvh] flex flex-col glass-card-strong rounded-3xl overflow-hidden animate-pop-in bg-white/95 dark:bg-[#171c26]/95 border border-line shadow-[0_24px_56px_-12px_rgba(4,6,12,0.58)]"
            >
                {/* Fixed Header */}
                <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-4 pb-3 border-b border-line shrink-0">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-palm-soft text-palm shrink-0">
                                <Pencil className="h-4 w-4" />
                            </span>
                            <h2 id="edit-harvest-title" className="text-base sm:text-lg font-extrabold text-ink truncate">
                                Edit Riwayat Panen TBS
                            </h2>
                        </div>
                        <p className="text-xs text-ink-muted mt-1">
                            Perbaiki timbangan, harga TBS, atau biaya panen — hasil bersih &amp; Arus Kas terkait otomatis disesuaikan.
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        aria-label="Tutup modal edit panen"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-muted/80 transition-colors shrink-0 cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
                    {linkedLedgerNotice && (
                        <div className="rounded-2xl border border-palm/20 bg-palm-soft/45 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-ink">
                            <Info className="h-4 w-4 text-palm shrink-0 mt-0.5" />
                            <p className="leading-relaxed">
                                Transaksi ini dibuat otomatis dari catatan panen TBS. Ubah data panen di sini agar pemasukan TBS dan seluruh biaya panen terkait di Arus Kas tetap sinkron.
                            </p>
                        </div>
                    )}

                    {/* Live Recalculation Summary */}
                    <div className="rounded-2xl border border-line bg-gradient-to-br from-palm-soft/40 via-white/30 to-lime-soft/35 dark:from-white/[0.04] dark:via-transparent dark:to-white/[0.02] p-3.5 sm:p-4 space-y-2.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                                Estimasi Hasil Bersih Baru
                            </span>
                            <span
                                className={`text-xl sm:text-2xl font-extrabold font-num ${
                                    preview.netRevenueIdr < 0 ? 'text-danger' : 'text-palm'
                                }`}
                            >
                                {formatIdr(preview.netRevenueIdr)}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line/70 text-xs">
                            <div className="min-w-0">
                                <span className="block text-[10px] text-ink-muted">Berat Netto</span>
                                <span className="font-bold font-num text-ink">{formatKg(preview.netWeightKg)}</span>
                            </div>
                            <div className="min-w-0">
                                <span className="block text-[10px] text-ink-muted">Harga / kg</span>
                                <span className="font-bold font-num text-ink">{formatIdr(preview.pricePerKgSnapshot)}</span>
                            </div>
                            <div className="min-w-0">
                                <span className="block text-[10px] text-ink-muted">Hasil Kotor</span>
                                <span className="font-bold font-num text-ink">{formatIdr(preview.grossRevenueIdr)}</span>
                            </div>
                            <div className="min-w-0">
                                <span className="block text-[10px] text-ink-muted">Biaya Panen</span>
                                <span className="font-bold font-num text-danger">
                                    -{formatIdr(preview.harvestCostTotalIdr)}
                                </span>
                            </div>
                        </div>
                        {preview.bjrKg !== null && (
                            <p className="text-[11px] text-ink-muted font-num">
                                BJR: <strong className="text-ink">{formatNumberId(preview.bjrKg)} kg/janjang</strong> ({preview.bunchCount} janjang)
                            </p>
                        )}
                    </div>

                    {error && (
                        <div className="rounded-2xl border border-danger/25 bg-danger-soft/80 px-3.5 py-2.5 text-xs font-semibold text-danger">
                            {error}
                        </div>
                    )}

                    {/* Primary Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_date" className="block text-xs font-semibold text-ink-muted">
                                Tanggal Panen
                            </label>
                            <input
                                id="edit_harvest_date"
                                type="date"
                                required
                                value={form.harvestDate}
                                onChange={(e) => setField('harvestDate', e.target.value)}
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                            />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_estate" className="block text-xs font-semibold text-ink-muted">
                                Kebun / Blok
                            </label>
                            <GlassSelect
                                id="edit_harvest_estate"
                                value={form.estateUuid}
                                onChange={(val) => setField('estateUuid', val)}
                                options={[
                                    { value: '', label: 'Umum (Semua Kebun)' },
                                    ...estates.map((est) => ({ value: est.clientUuid, label: est.name })),
                                ]}
                            />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_gross" className="block text-xs font-semibold text-ink-muted">
                                Berat Kotor / Bruto (kg)
                            </label>
                            <input
                                id="edit_harvest_gross"
                                type="text"
                                inputMode="decimal"
                                required
                                value={form.grossWeightKg}
                                onChange={(e) => setField('grossWeightKg', formatDecimalInput(e.target.value))}
                                placeholder="1.500"
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-bold font-num"
                            />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_price" className="block text-xs font-semibold text-ink-muted">
                                Harga TBS (Rp/kg)
                            </label>
                            <input
                                id="edit_harvest_price"
                                type="text"
                                inputMode="numeric"
                                value={form.pricePerKg}
                                onChange={(e) => setField('pricePerKg', formatIntegerInput(e.target.value))}
                                placeholder="3.150"
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-bold font-num"
                            />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_tare" className="block text-xs font-semibold text-ink-muted">
                                Potongan Tara (kg)
                            </label>
                            <input
                                id="edit_harvest_tare"
                                type="text"
                                inputMode="decimal"
                                value={form.tareWeightKg}
                                onChange={(e) => setField('tareWeightKg', formatDecimalInput(e.target.value))}
                                placeholder="0"
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-num"
                            />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_sort" className="block text-xs font-semibold text-ink-muted">
                                Sortasi (%)
                            </label>
                            <input
                                id="edit_harvest_sort"
                                type="text"
                                inputMode="decimal"
                                value={form.sortationPercent}
                                onChange={(e) => setField('sortationPercent', formatDecimalInput(e.target.value))}
                                placeholder="3"
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-num"
                            />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_bunches" className="block text-xs font-semibold text-ink-muted">
                                Jumlah Janjang (Opsional)
                            </label>
                            <input
                                id="edit_harvest_bunches"
                                type="text"
                                inputMode="numeric"
                                value={form.bunchCount}
                                onChange={(e) => setField('bunchCount', formatIntegerInput(e.target.value))}
                                placeholder="0"
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-num"
                            />
                        </div>

                        <div className="space-y-1.5 min-w-0">
                            <label htmlFor="edit_harvest_ram" className="block text-xs font-semibold text-ink-muted">
                                Nama RAM / PKS (Opsional)
                            </label>
                            <input
                                id="edit_harvest_ram"
                                type="text"
                                value={form.buyerRamName}
                                onChange={(e) => setField('buyerRamName', e.target.value)}
                                placeholder="Contoh: RAM Berkah Jaya"
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                            />
                        </div>
                    </div>

                    {/* Direct Costs Section */}
                    <div className="pt-2 border-t border-line space-y-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                            Biaya &amp; Potongan Panen
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="space-y-1.5 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor="edit_harvest_labor" className="text-xs font-semibold text-ink-muted">
                                        Upah Panen
                                    </label>
                                    {preview.harvestLaborIdr > 0 && (
                                        <span className="text-[11px] font-bold font-num text-danger">
                                            -{formatIdr(preview.harvestLaborIdr)}
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <GlassSelect<LaborMode>
                                        value={form.laborMode}
                                        onChange={(val) => setField('laborMode', val)}
                                        options={[
                                            { value: 'per_kg', label: 'Rp/kg' },
                                            { value: 'per_bunch', label: 'Rp/janjang' },
                                            { value: 'flat', label: 'Borongan' },
                                        ]}
                                    />
                                    <input
                                        id="edit_harvest_labor"
                                        type="text"
                                        inputMode="numeric"
                                        value={form.laborRate}
                                        onChange={(e) => setField('laborRate', formatIntegerInput(e.target.value))}
                                        placeholder="200"
                                        className="glass-input w-full h-11 rounded-2xl px-3 text-sm font-num"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor="edit_harvest_langsir" className="text-xs font-semibold text-ink-muted">
                                        Ongkos Langsir
                                    </label>
                                    {preview.langsirIdr > 0 && (
                                        <span className="text-[11px] font-bold font-num text-danger">
                                            -{formatIdr(preview.langsirIdr)}
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <GlassSelect<SimpleCostMode>
                                        value={form.langsirMode}
                                        onChange={(val) => setField('langsirMode', val)}
                                        options={[
                                            { value: 'per_kg', label: 'Rp/kg' },
                                            { value: 'flat', label: 'Borongan' },
                                        ]}
                                    />
                                    <input
                                        id="edit_harvest_langsir"
                                        type="text"
                                        inputMode="numeric"
                                        value={form.langsirRate}
                                        onChange={(e) => setField('langsirRate', formatIntegerInput(e.target.value))}
                                        placeholder="50"
                                        className="glass-input w-full h-11 rounded-2xl px-3 text-sm font-num"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor="edit_harvest_transport" className="text-xs font-semibold text-ink-muted">
                                        Muat &amp; Angkut
                                    </label>
                                    {preview.transportIdr > 0 && (
                                        <span className="text-[11px] font-bold font-num text-danger">
                                            -{formatIdr(preview.transportIdr)}
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <GlassSelect<SimpleCostMode>
                                        value={form.transportMode}
                                        onChange={(val) => setField('transportMode', val)}
                                        options={[
                                            { value: 'per_kg', label: 'Rp/kg' },
                                            { value: 'flat', label: 'Borongan' },
                                        ]}
                                    />
                                    <input
                                        id="edit_harvest_transport"
                                        type="text"
                                        inputMode="numeric"
                                        value={form.transportRate}
                                        onChange={(e) => setField('transportRate', formatIntegerInput(e.target.value))}
                                        placeholder="100"
                                        className="glass-input w-full h-11 rounded-2xl px-3 text-sm font-num"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="edit_harvest_other" className="block text-xs font-semibold text-ink-muted">
                                    Potongan Lain / Kasbon (Rp)
                                </label>
                                <input
                                    id="edit_harvest_other"
                                    type="text"
                                    inputMode="numeric"
                                    value={form.otherDeductionIdr}
                                    onChange={(e) => setField('otherDeductionIdr', formatIntegerInput(e.target.value))}
                                    placeholder="0"
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-num"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                        <label htmlFor="edit_harvest_notes" className="block text-xs font-semibold text-ink-muted">
                            Catatan (Opsional)
                        </label>
                        <input
                            id="edit_harvest_notes"
                            type="text"
                            value={form.notes}
                            onChange={(e) => setField('notes', e.target.value)}
                            placeholder="Catatan tambahan panen"
                            className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                        />
                    </div>
                </div>

                {/* Fixed Footer */}
                <div className="px-4 sm:px-6 py-3.5 border-t border-line bg-surface-muted/30 dark:bg-white/[0.02] shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="h-11 px-5 rounded-full text-sm font-semibold text-ink-muted hover:text-ink hover:bg-surface-muted/70 transition-colors cursor-pointer"
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="btn-primary-pill h-11 inline-flex items-center justify-center gap-2 rounded-full px-6 text-sm font-bold shrink-0 disabled:opacity-60 cursor-pointer"
                    >
                        <Save className="h-4 w-4" />
                        <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                    </button>
                </div>
            </form>
        </div>,
        document.body,
    );
}
