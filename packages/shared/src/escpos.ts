import type { WhatsAppReceiptParams } from './calculator';
import { formatDateId, formatIdr, formatKg, formatNumberId } from './format';

function padColumns(left: string, right: string, width: number): string {
    const cleanLeft = left.replace(/[^\x20-\x7E]/g, '');
    const cleanRight = right.replace(/[^\x20-\x7E]/g, '');
    const gap = width - cleanLeft.length - cleanRight.length;
    if (gap >= 1) {
        return `${cleanLeft}${' '.repeat(gap)}${cleanRight}`;
    }
    const maxLeft = Math.max(1, width - cleanRight.length - 1);
    return `${cleanLeft.slice(0, maxLeft)} ${cleanRight}`.slice(0, width);
}

function centerLine(text: string, width: number): string {
    const clean = text.replace(/[^\x20-\x7E]/g, '').slice(0, width);
    const pad = Math.floor((width - clean.length) / 2);
    return `${' '.repeat(Math.max(0, pad))}${clean}`;
}

export function buildEscPosReceiptLines(params: WhatsAppReceiptParams, width = 32): string[] {
    const { harvestDate, estateName, buyerRamName, notes, result } = params;
    const sep = '-'.repeat(width);
    const eq = '='.repeat(width);

    const lines: string[] = [
        centerLine('SAKU', width),
        centerLine('SAWIT ANALISIS KAS UNTUNG', width),
        centerLine('NOTA PANEN TBS (58MM)', width),
        sep,
        padColumns('Tanggal', formatDateId(harvestDate), width),
    ];

    if (estateName?.trim()) {
        lines.push(padColumns('Kebun', estateName.trim().slice(0, 18), width));
    }
    if (buyerRamName?.trim()) {
        lines.push(padColumns('RAM/PKS', buyerRamName.trim().slice(0, 18), width));
    }

    lines.push(sep, padColumns('Bruto', formatKg(result.grossWeightKg), width));

    if (result.tareWeightKg > 0) {
        lines.push(padColumns('Pot. Tara', `-${formatKg(result.tareWeightKg)}`, width));
    }
    if (result.sortationPercent > 0) {
        lines.push(
            padColumns(
                `Sortasi ${formatNumberId(result.sortationPercent)}%`,
                `-${formatKg(result.sortationWeightKg)}`,
                width,
            ),
        );
    }

    lines.push(
        padColumns('NETTO', formatKg(result.netWeightKg), width),
        padColumns('Harga/kg', formatIdr(result.pricePerKgSnapshot), width),
        padColumns('Hasil Kotor', formatIdr(result.grossRevenueIdr), width),
    );

    if (result.harvestCostTotalIdr > 0) {
        lines.push(sep);
        if (result.harvestLaborIdr > 0) {
            lines.push(padColumns('Upah Panen', `-${formatIdr(result.harvestLaborIdr)}`, width));
        }
        if (result.langsirIdr > 0) {
            lines.push(padColumns('Langsir', `-${formatIdr(result.langsirIdr)}`, width));
        }
        if (result.transportIdr > 0) {
            lines.push(padColumns('Angkut', `-${formatIdr(result.transportIdr)}`, width));
        }
        if (result.otherDeductionIdr > 0) {
            lines.push(padColumns('Pot. Lain', `-${formatIdr(result.otherDeductionIdr)}`, width));
        }
    }

    lines.push(eq, padColumns('HASIL BERSIH', formatIdr(result.netRevenueIdr), width), eq);

    if (result.bjrKg !== null) {
        lines.push(padColumns('BJR', `${formatNumberId(result.bjrKg)} kg/jjg`, width));
    }
    if (notes?.trim()) {
        lines.push(`Catatan: ${notes.trim().replace(/[^\x20-\x7E]/g, '').slice(0, width - 9)}`);
    }
    lines.push(centerLine('Terima Kasih', width));

    return lines;
}

export function buildEscPosReceiptBytes(params: WhatsAppReceiptParams, width = 32): Uint8Array {
    const lines = buildEscPosReceiptLines(params, width);
    const encoder = new TextEncoder();
    const init = new Uint8Array([0x1b, 0x40]); // ESC @ initialize printer
    const body = encoder.encode(`${lines.join('\n')}\n\n\n`);
    const cut = new Uint8Array([0x1d, 0x56, 0x42, 0x00]); // GS V 66 0 partial cut

    const out = new Uint8Array(init.length + body.length + cut.length);
    out.set(init, 0);
    out.set(body, init.length);
    out.set(cut, init.length + body.length);
    return out;
}
