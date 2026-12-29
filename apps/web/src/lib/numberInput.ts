/**
 * Format an integer input string with Indonesian dot thousand separators (e.g. "3150" -> "3.150").
 */
export function formatIntegerInput(raw: string): string {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Parse a dot-formatted integer input string back into a non-negative integer.
 */
export function parseIntegerInput(raw: string): number {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return 0;
    const n = Number.parseInt(digits, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Format a decimal input string with dot thousand separators and comma decimal separator (e.g. "15000,5" -> "15.000,5").
 */
export function formatDecimalInput(raw: string, maxDecimals = 2): string {
    const hasComma = raw.includes(',');
    const [intRaw, decRaw = ''] = raw.split(',');
    const intDigits = intRaw.replace(/\D/g, '');
    const formattedInt = intDigits ? intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : hasComma ? '0' : '';
    if (!hasComma) return formattedInt;
    const decDigits = decRaw.replace(/\D/g, '').slice(0, maxDecimals);
    return `${formattedInt},${decDigits}`;
}

/**
 * Parse an Indonesian-formatted decimal input string (dot thousands, comma decimal) into a non-negative number.
 */
export function parseDecimalInput(raw: string): number {
    const normalized = raw.replace(/\./g, '').replace(',', '.').replace(/[^0-9.]/g, '');
    const n = Number.parseFloat(normalized);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Convert a numeric value into an Indonesian-formatted decimal input string (e.g. 1250.5 -> "1.250,5").
 */
export function numberToDecimalInput(value: number, maxDecimals = 2): string {
    if (!Number.isFinite(value) || value <= 0) return '';
    const fixed = Number(value.toFixed(maxDecimals)).toString().replace('.', ',');
    return formatDecimalInput(fixed, maxDecimals);
}
