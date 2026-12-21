import type { CalculatorDraft } from './calculator';

const LAST_PRICE_KEY = 'sawitkalkulator:last_price_idr';
const PENDING_DRAFT_KEY = 'sawitkalkulator:pending_harvest_draft';
const OFFLINE_QUEUE_KEY = 'sawitkalkulator:offline_harvest_queue';

export interface OfflineQueuedHarvest {
    idempotency_key: string;
    saved_at: string;
    payload: Record<string, string | number | null>;
}

export function loadLastPrice(): number | null {
    try {
        const raw = window.localStorage.getItem(LAST_PRICE_KEY);
        if (!raw) return null;
        const parsed = Number.parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
        return null;
    }
}

export function saveLastPrice(pricePerKg: number): void {
    try {
        if (pricePerKg > 0) {
            window.localStorage.setItem(LAST_PRICE_KEY, String(Math.round(pricePerKg)));
        }
    } catch {
        // Ignore storage quota/privacy restrictions
    }
}

export function savePendingDraft(draft: CalculatorDraft): void {
    try {
        window.localStorage.setItem(PENDING_DRAFT_KEY, JSON.stringify(draft));
    } catch {
        // Ignore storage quota/privacy restrictions
    }
}

export function loadPendingDraft(): CalculatorDraft | null {
    try {
        const raw = window.localStorage.getItem(PENDING_DRAFT_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as CalculatorDraft;
    } catch {
        return null;
    }
}

export function clearPendingDraft(): void {
    try {
        window.localStorage.removeItem(PENDING_DRAFT_KEY);
    } catch {
        // Ignore
    }
}

export function loadOfflineQueue(): OfflineQueuedHarvest[] {
    try {
        const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as OfflineQueuedHarvest[]) : [];
    } catch {
        return [];
    }
}

export function enqueueOfflineHarvest(item: OfflineQueuedHarvest): OfflineQueuedHarvest[] {
    const current = loadOfflineQueue();
    const updated = [...current, item];
    try {
        window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(updated));
    } catch {
        // Ignore
    }
    return updated;
}

export function removeOfflineHarvest(idempotencyKey: string): OfflineQueuedHarvest[] {
    const updated = loadOfflineQueue().filter((item) => item.idempotency_key !== idempotencyKey);
    try {
        window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(updated));
    } catch {
        // Ignore
    }
    return updated;
}
