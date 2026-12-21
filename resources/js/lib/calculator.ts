import { formatDateId, formatIdr, formatKg, formatNumberId } from './format';

export type LaborMode = 'per_kg' | 'per_bunch' | 'flat';
export type SimpleCostMode = 'per_kg' | 'flat';

export interface CalculatorDraft {
    estate_id: string;
    harvest_date: string;
    gross_weight_kg: string;
    tare_weight_kg: string;
    sortation_percent: string;
    price_per_kg: string;
    bunch_count: string;
    labor_mode: LaborMode;
    labor_rate: string;
    langsir_mode: SimpleCostMode;
    langsir_rate: string;
    transport_mode: SimpleCostMode;
    transport_rate: string;
    other_deduction_idr: string;
    buyer_ram_name: string;
    notes: string;
}

export interface TbsCalculationPreview {
    grossWeightKg: number;
    tareWeightKg: number;
    sortationPercent: number;
    sortationWeightKg: number;
    netWeightKg: number;
    bunchCount: number | null;
    bjrKg: number | null;
    pricePerKg: number;
    grossRevenueIdr: number;
    harvestLaborIdr: number;
    langsirIdr: number;
    transportIdr: number;
    otherDeductionIdr: number;
    harvestCostTotalIdr: number;
    netRevenueIdr: number;
    effectivePricePerKg: number;
}

function roundHalfUp(value: number, decimals = 0): number {
    const factor = 10 ** decimals;
    const sign = value < 0 ? -1 : 1;
    return (sign * Math.floor(Math.abs(value) * factor + 0.5 + 1e-9)) / factor;
}

function toNumber(raw: string): number {
    const clean = raw.replace(',', '.').replace(/[^0-9.]/g, '');
    const n = Number.parseFloat(clean);
    return Number.isFinite(n) && n >= 0 ? n : 0;
}

function toInt(raw: string): number {
    const clean = raw.replace(/[^\d]/g, '');
    const n = Number.parseInt(clean, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function calculateTbsPreview(draft: CalculatorDraft): TbsCalculationPreview {
    const grossWeightKg = roundHalfUp(toNumber(draft.gross_weight_kg), 2);
    const tareWeightKg = roundHalfUp(toNumber(draft.tare_weight_kg), 2);
    const sortationPercent = Math.min(100, roundHalfUp(toNumber(draft.sortation_percent), 2));
    const pricePerKg = toInt(draft.price_per_kg);

    const weightAfterTare = Math.max(0, roundHalfUp(grossWeightKg - tareWeightKg, 2));
    const sortationWeightKg = roundHalfUp(weightAfterTare * (sortationPercent / 100), 2);
    const netWeightKg = Math.max(0, roundHalfUp(weightAfterTare - sortationWeightKg, 2));

    const grossRevenueIdr = roundHalfUp(netWeightKg * pricePerKg, 0);

    const parsedBunch = toInt(draft.bunch_count);
    const bunchCount = parsedBunch > 0 ? parsedBunch : null;
    const bjrKg = bunchCount && grossWeightKg > 0 ? roundHalfUp(grossWeightKg / bunchCount, 2) : null;

    const resolveCost = (mode: LaborMode | SimpleCostMode, rate: number): number => {
        if (rate <= 0) return 0;
        if (mode === 'per_kg') return roundHalfUp(netWeightKg * rate, 0);
        if (mode === 'per_bunch') return bunchCount ? rate * bunchCount : 0;
        return rate;
    };

    const harvestLaborIdr = resolveCost(draft.labor_mode, toInt(draft.labor_rate));
    const langsirIdr = resolveCost(draft.langsir_mode, toInt(draft.langsir_rate));
    const transportIdr = resolveCost(draft.transport_mode, toInt(draft.transport_rate));
    const otherDeductionIdr = toInt(draft.other_deduction_idr);

    const harvestCostTotalIdr = harvestLaborIdr + langsirIdr + transportIdr + otherDeductionIdr;
    const netRevenueIdr = grossRevenueIdr - harvestCostTotalIdr;
    const effectivePricePerKg = netWeightKg > 0 ? roundHalfUp(netRevenueIdr / netWeightKg, 0) : 0;

    return {
        grossWeightKg,
        tareWeightKg,
        sortationPercent,
        sortationWeightKg,
        netWeightKg,
        bunchCount,
        bjrKg,
        pricePerKg,
        grossRevenueIdr,
        harvestLaborIdr,
        langsirIdr,
        transportIdr,
        otherDeductionIdr,
        harvestCostTotalIdr,
        netRevenueIdr,
        effectivePricePerKg,
    };
}

export function buildWhatsAppReceiptText(
    draft: CalculatorDraft,
    preview: TbsCalculationPreview,
    estateName?: string,
): string {
    const lines = [
        '*NOTA PANEN SAWIT (TBS)*',
        `Tanggal: ${formatDateId(draft.harvest_date)}`,
    ];

    if (estateName) lines.push(`Kebun: ${estateName}`);
    if (draft.buyer_ram_name.trim()) lines.push(`RAM/PKS: ${draft.buyer_ram_name.trim()}`);

    lines.push(
        '-------------------------',
        `Bruto: ${formatKg(preview.grossWeightKg)}`,
    );

    if (preview.tareWeightKg > 0) {
        lines.push(`Pot. Tara: -${formatKg(preview.tareWeightKg)}`);
    }
    if (preview.sortationPercent > 0) {
        lines.push(
            `Sortasi (${formatNumberId(preview.sortationPercent)}%): -${formatKg(preview.sortationWeightKg)}`,
        );
    }

    lines.push(
        `*Netto: ${formatKg(preview.netWeightKg)}*`,
        `Harga TBS: ${formatIdr(preview.pricePerKg)}/kg`,
        `Hasil Kotor: ${formatIdr(preview.grossRevenueIdr)}`,
    );

    if (preview.harvestCostTotalIdr > 0) {
        lines.push('-------------------------');
        if (preview.harvestLaborIdr > 0) lines.push(`Upah Panen: -${formatIdr(preview.harvestLaborIdr)}`);
        if (preview.langsirIdr > 0) lines.push(`Langsir: -${formatIdr(preview.langsirIdr)}`);
        if (preview.transportIdr > 0) lines.push(`Muat & Angkut: -${formatIdr(preview.transportIdr)}`);
        if (preview.otherDeductionIdr > 0) lines.push(`Potongan Lain: -${formatIdr(preview.otherDeductionIdr)}`);
    }

    lines.push(
        '=========================',
        `*HASIL BERSIH: ${formatIdr(preview.netRevenueIdr)}*`,
    );

    if (preview.bjrKg !== null) {
        lines.push(`BJR: ${formatNumberId(preview.bjrKg)} kg/janjang (${preview.bunchCount} janjang)`);
    }
    if (draft.notes.trim()) {
        lines.push(`Catatan: ${draft.notes.trim()}`);
    }

    lines.push('', '_Dihitung via SawitKalkulator_');

    return lines.join('\n');
}
