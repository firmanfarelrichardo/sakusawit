export function formatIdr(amount: number): string {
    const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
    const prefix = safe < 0 ? '-Rp ' : 'Rp ';
    return prefix + new Intl.NumberFormat('id-ID').format(Math.abs(safe));
}

export function formatNumberId(value: number, maxFractionDigits = 2): string {
    const safe = Number.isFinite(value) ? value : 0;
    return new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: 0,
        maximumFractionDigits: maxFractionDigits,
    }).format(safe);
}

export function formatKg(kg: number): string {
    return `${formatNumberId(kg, 2)} kg`;
}

export function formatDateId(dateString: string): string {
    if (!dateString) return '-';
    const parsed = new Date(`${dateString.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateString;
    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(parsed);
}

export function parseIntInput(raw: string): number {
    const digits = raw.replace(/[^\d]/g, '');
    if (!digits) return 0;
    return Math.min(Number.parseInt(digits, 10) || 0, 99999999999);
}

export function parseDecimalInput(raw: string): number {
    const normalized = raw.replace(',', '.').replace(/[^0-9.]/g, '');
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function generateUuid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}
