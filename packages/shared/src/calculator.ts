import Decimal from 'decimal.js';
import { formatDateId, formatIdr, formatKg, formatNumberId } from './format';

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export type LaborMode = 'per_kg' | 'per_bunch' | 'flat';
export type SimpleCostMode = 'per_kg' | 'flat';

export interface TbsCalculationInput {
    grossWeightKg: number;
    tareWeightKg?: number;
    sortationPercent?: number;
    pricePerKg: number;
    bunchCount?: number | null;
    laborMode?: LaborMode;
    laborRate?: number;
    langsirMode?: SimpleCostMode;
    langsirRate?: number;
    transportMode?: SimpleCostMode;
    transportRate?: number;
    otherDeductionIdr?: number;
}

export interface TbsCalculationResult {
    grossWeightKg: number;
    tareWeightKg: number;
    sortationPercent: number;
    sortationWeightKg: number;
    netWeightKg: number;
    bunchCount: number | null;
    bjrKg: number | null;
    pricePerKgSnapshot: number;
    grossRevenueIdr: number;
    harvestLaborIdr: number;
    langsirIdr: number;
    transportIdr: number;
    otherDeductionIdr: number;
    harvestCostTotalIdr: number;
    netRevenueIdr: number;
    effectivePricePerKg: number;
}

function clampNonNegDecimal(value: number | undefined, decimals = 2): Decimal {
    const safe = Number.isFinite(value) && (value ?? 0) > 0 ? (value as number) : 0;
    return new Decimal(safe).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
}

function clampNonNegInt(value: number | undefined): number {
    if (!Number.isFinite(value) || (value ?? 0) <= 0) return 0;
    return Math.round(value as number);
}

function resolveCost(
    mode: LaborMode | SimpleCostMode,
    rate: number,
    netWeight: Decimal,
    bunchCount: number | null,
): number {
    if (rate <= 0) return 0;
    if (mode === 'per_kg') {
        return netWeight.mul(rate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    }
    if (mode === 'per_bunch') {
        return bunchCount ? rate * bunchCount : 0;
    }
    return rate;
}

export function calculateTbsHarvest(input: TbsCalculationInput): TbsCalculationResult {
    const gross = clampNonNegDecimal(input.grossWeightKg, 2);
    const tare = clampNonNegDecimal(input.tareWeightKg, 2);
    const sortPctRaw = clampNonNegDecimal(input.sortationPercent, 2);
    const sortPct = sortPctRaw.gt(100) ? new Decimal(100) : sortPctRaw;
    const pricePerKg = clampNonNegInt(input.pricePerKg);

    const afterTareRaw = gross.sub(tare);
    const afterTare = afterTareRaw.gt(0) ? afterTareRaw : new Decimal(0);

    const sortationWeight = afterTare.mul(sortPct).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const netRaw = afterTare.sub(sortationWeight).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const netWeight = netRaw.gt(0) ? netRaw : new Decimal(0);

    const grossRevenueIdr = netWeight.mul(pricePerKg).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

    const bunchCount =
        input.bunchCount !== undefined && input.bunchCount !== null && input.bunchCount > 0
            ? Math.floor(input.bunchCount)
            : null;

    const bjrKg =
        bunchCount !== null && gross.gt(0)
            ? gross.div(bunchCount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()
            : null;

    const harvestLaborIdr = resolveCost(
        input.laborMode ?? 'per_kg',
        clampNonNegInt(input.laborRate),
        netWeight,
        bunchCount,
    );
    const langsirIdr = resolveCost(
        input.langsirMode ?? 'per_kg',
        clampNonNegInt(input.langsirRate),
        netWeight,
        bunchCount,
    );
    const transportIdr = resolveCost(
        input.transportMode ?? 'per_kg',
        clampNonNegInt(input.transportRate),
        netWeight,
        bunchCount,
    );
    const otherDeductionIdr = clampNonNegInt(input.otherDeductionIdr);

    const harvestCostTotalIdr = harvestLaborIdr + langsirIdr + transportIdr + otherDeductionIdr;
    const netRevenueIdr = grossRevenueIdr - harvestCostTotalIdr;

    const effectivePricePerKg = netWeight.gt(0)
        ? new Decimal(netRevenueIdr).div(netWeight).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
        : 0;

    return {
        grossWeightKg: gross.toNumber(),
        tareWeightKg: tare.toNumber(),
        sortationPercent: sortPct.toNumber(),
        sortationWeightKg: sortationWeight.toNumber(),
        netWeightKg: netWeight.toNumber(),
        bunchCount,
        bjrKg,
        pricePerKgSnapshot: pricePerKg,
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

export function calculateHppPerKg(totalExpenseIdr: number, totalNetWeightKg: number): number | null {
    const weight = new Decimal(Number.isFinite(totalNetWeightKg) ? totalNetWeightKg : 0).toDecimalPlaces(
        2,
        Decimal.ROUND_HALF_UP,
    );
    if (weight.lte(0)) return null;
    const safeExpense = Math.max(0, Math.round(Number.isFinite(totalExpenseIdr) ? totalExpenseIdr : 0));
    return new Decimal(safeExpense).div(weight).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export interface WhatsAppReceiptParams {
    harvestDate: string;
    estateName?: string | null;
    buyerRamName?: string | null;
    notes?: string | null;
    result: TbsCalculationResult;
}

export function buildWhatsAppReceiptText(params: WhatsAppReceiptParams): string {
    const { harvestDate, estateName, buyerRamName, notes, result } = params;
    const lines = ['*NOTA PANEN SAWIT (TBS)*', `Tanggal: ${formatDateId(harvestDate)}`];

    if (estateName?.trim()) lines.push(`Kebun: ${estateName.trim()}`);
    if (buyerRamName?.trim()) lines.push(`RAM/PKS: ${buyerRamName.trim()}`);

    lines.push('-------------------------', `Bruto: ${formatKg(result.grossWeightKg)}`);

    if (result.tareWeightKg > 0) {
        lines.push(`Pot. Tara: -${formatKg(result.tareWeightKg)}`);
    }
    if (result.sortationPercent > 0) {
        lines.push(`Sortasi (${formatNumberId(result.sortationPercent)}%): -${formatKg(result.sortationWeightKg)}`);
    }

    lines.push(
        `*Netto: ${formatKg(result.netWeightKg)}*`,
        `Harga TBS: ${formatIdr(result.pricePerKgSnapshot)}/kg`,
        `Hasil Kotor: ${formatIdr(result.grossRevenueIdr)}`,
    );

    if (result.harvestCostTotalIdr > 0) {
        lines.push('-------------------------');
        if (result.harvestLaborIdr > 0) lines.push(`Upah Panen: -${formatIdr(result.harvestLaborIdr)}`);
        if (result.langsirIdr > 0) lines.push(`Langsir: -${formatIdr(result.langsirIdr)}`);
        if (result.transportIdr > 0) lines.push(`Muat & Angkut: -${formatIdr(result.transportIdr)}`);
        if (result.otherDeductionIdr > 0) lines.push(`Potongan Lain: -${formatIdr(result.otherDeductionIdr)}`);
    }

    lines.push('=========================', `*HASIL BERSIH: ${formatIdr(result.netRevenueIdr)}*`);

    if (result.bjrKg !== null) {
        lines.push(`BJR: ${formatNumberId(result.bjrKg)} kg/janjang (${result.bunchCount} janjang)`);
    }
    if (notes?.trim()) {
        lines.push(`Catatan: ${notes.trim()}`);
    }

    lines.push('', '_Dihitung via SAKU (Sawit, Analisis, Kas, Untung)_');

    return lines.join('\n');
}
