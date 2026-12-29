import { describe, expect, it } from 'vitest';
import {
    buildEscPosReceiptBytes,
    buildEscPosReceiptLines,
    buildWhatsAppReceiptText,
    calculateHppPerKg,
    calculateTbsHarvest,
    DEFAULT_PALM_CATEGORIES,
    harvestInputSchema,
} from '../src/index';

describe('@sawit/shared TBS Calculator (decimal.js exact math)', () => {
    it('calculates standard harvest with sortation and per_kg direct costs', () => {
        const result = calculateTbsHarvest({
            grossWeightKg: 1500,
            tareWeightKg: 0,
            sortationPercent: 3,
            pricePerKg: 2850,
            bunchCount: 100,
            laborMode: 'per_kg',
            laborRate: 200,
            langsirMode: 'per_kg',
            langsirRate: 50,
            transportMode: 'per_kg',
            transportRate: 100,
            otherDeductionIdr: 0,
        });

        expect(result.sortationWeightKg).toBe(45);
        expect(result.netWeightKg).toBe(1455);
        expect(result.grossRevenueIdr).toBe(4146750);
        expect(result.harvestLaborIdr).toBe(291000);
        expect(result.langsirIdr).toBe(72750);
        expect(result.transportIdr).toBe(145500);
        expect(result.otherDeductionIdr).toBe(0);
        expect(result.harvestCostTotalIdr).toBe(509250);
        expect(result.netRevenueIdr).toBe(3637500);
        expect(result.bjrKg).toBe(15);
        expect(result.effectivePricePerKg).toBe(2500);
    });

    it('calculates decimal weights & tare with exact HALF_UP integer Rupiah (no float drift)', () => {
        // weightAfterTare = 1250.55 - 20.25 = 1230.30
        // sortation = 1230.30 * 2.5% = 30.7575 -> 30.76
        // net = 1230.30 - 30.76 = 1199.54
        // grossRevenue = 1199.54 * 2875 = 3448677.50 -> 3448678 (HALF_UP)
        const result = calculateTbsHarvest({
            grossWeightKg: 1250.55,
            tareWeightKg: 20.25,
            sortationPercent: 2.5,
            pricePerKg: 2875,
        });

        expect(result.sortationWeightKg).toBe(30.76);
        expect(result.netWeightKg).toBe(1199.54);
        expect(result.grossRevenueIdr).toBe(3448678);
        expect(result.netRevenueIdr).toBe(3448678);
        expect(result.bjrKg).toBeNull();
    });

    it('supports per_bunch and flat cost modes', () => {
        const result = calculateTbsHarvest({
            grossWeightKg: 2000,
            tareWeightKg: 0,
            sortationPercent: 0,
            pricePerKg: 3000,
            bunchCount: 120,
            laborMode: 'per_bunch',
            laborRate: 3500,
            langsirMode: 'flat',
            langsirRate: 150000,
            transportMode: 'flat',
            transportRate: 250000,
            otherDeductionIdr: 50000,
        });

        expect(result.grossRevenueIdr).toBe(6000000);
        expect(result.harvestLaborIdr).toBe(420000);
        expect(result.langsirIdr).toBe(150000);
        expect(result.transportIdr).toBe(250000);
        expect(result.otherDeductionIdr).toBe(50000);
        expect(result.harvestCostTotalIdr).toBe(870000);
        expect(result.netRevenueIdr).toBe(5130000);
        expect(result.bjrKg).toBe(16.67);
    });

    it('clamps net weight to 0 when tare exceeds gross and guards division-by-zero', () => {
        const result = calculateTbsHarvest({
            grossWeightKg: 100,
            tareWeightKg: 250,
            sortationPercent: 5,
            pricePerKg: 2900,
            bunchCount: 0,
        });

        expect(result.sortationWeightKg).toBe(0);
        expect(result.netWeightKg).toBe(0);
        expect(result.grossRevenueIdr).toBe(0);
        expect(result.netRevenueIdr).toBe(0);
        expect(result.bjrKg).toBeNull();
        expect(result.effectivePricePerKg).toBe(0);
    });

    it('allows negative net revenue when kasbon exceeds gross revenue', () => {
        const result = calculateTbsHarvest({
            grossWeightKg: 200,
            pricePerKg: 2000,
            otherDeductionIdr: 600000,
        });

        expect(result.grossRevenueIdr).toBe(400000);
        expect(result.netRevenueIdr).toBe(-200000);
        expect(result.effectivePricePerKg).toBe(-1000);
    });

    it('calculates HPP per kg and returns null when total net weight is zero', () => {
        expect(calculateHppPerKg(2900000, 2000)).toBe(1450);
        expect(calculateHppPerKg(2000000, 1499.5)).toBe(1334);
        expect(calculateHppPerKg(1500000, 0)).toBeNull();
    });

    it('validates harvest payload strictly and rejects invalid sortation or negative weight', () => {
        expect(
            harvestInputSchema.safeParse({
                harvestDate: '2026-12-21',
                grossWeightKg: -10,
                pricePerKg: 2800,
            }).success,
        ).toBe(false);

        expect(
            harvestInputSchema.safeParse({
                harvestDate: '2026-12-21',
                grossWeightKg: 1000,
                sortationPercent: 120,
                pricePerKg: 2800,
            }).success,
        ).toBe(false);

        expect(DEFAULT_PALM_CATEGORIES.length).toBe(13);
    });

    it('formats WhatsApp receipt cleanly in Indonesian', () => {
        const calc = calculateTbsHarvest({
            grossWeightKg: 1500,
            sortationPercent: 3,
            pricePerKg: 2850,
            laborMode: 'per_kg',
            laborRate: 200,
        });
        const text = buildWhatsAppReceiptText({
            harvestDate: '2026-12-21',
            estateName: 'Kebun Utama',
            buyerRamName: 'RAM Berkah',
            result: calc,
        });

        expect(text).toContain('NOTA PANEN SAWIT (TBS)');
        expect(text).not.toContain('Kebun Utama');
        expect(text).toContain('RAM Berkah');
        expect(text).toContain('Rp 3.855.750');
    });

    it('formats 58mm ESC/POS thermal receipt within 32 columns with init and cut commands', () => {
        const calc = calculateTbsHarvest({
            grossWeightKg: 1200,
            sortationPercent: 2,
            pricePerKg: 2900,
            laborMode: 'per_kg',
            laborRate: 200,
        });
        const params = {
            harvestDate: '2026-12-22',
            estateName: 'Kebun Utama',
            buyerRamName: 'RAM Makmur',
            result: calc,
        };
        const lines = buildEscPosReceiptLines(params, 32);
        expect(lines.length).toBeGreaterThan(8);
        expect(lines.join('\n')).not.toContain('Kebun Utama');
        for (const line of lines) {
            expect(line.length).toBeLessThanOrEqual(32);
        }
        expect(lines.join('\n')).toContain('HASIL BERSIH');

        const bytes = buildEscPosReceiptBytes(params, 32);
        // Starts with ESC @ (0x1B 0x40) and ends with GS V 66 0 (0x1D 0x56 0x42 0x00)
        expect(bytes[0]).toBe(0x1b);
        expect(bytes[1]).toBe(0x40);
        expect(bytes[bytes.length - 4]).toBe(0x1d);
        expect(bytes[bytes.length - 3]).toBe(0x56);
        expect(bytes[bytes.length - 2]).toBe(0x42);
        expect(bytes[bytes.length - 1]).toBe(0x00);
    });
});
