import { Preferences } from '@capacitor/preferences';

const TOKEN_KEY = 'sawit_access_token';
const REFRESH_TOKEN_KEY = 'sawit_refresh_token';
const SESSION_KEY = 'sawit_session_cache';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1';

interface RefreshedSession {
    accessToken: string;
    refreshToken?: string;
    user: unknown;
    workspace: unknown;
}

type TokenRefreshListener = (session: RefreshedSession) => void;
const tokenRefreshListeners = new Set<TokenRefreshListener>();
let refreshInFlight: Promise<RefreshedSession | null> | null = null;

export function subscribeTokenRefresh(listener: TokenRefreshListener): () => void {
    tokenRefreshListeners.add(listener);
    return () => {
        tokenRefreshListeners.delete(listener);
    };
}

async function refreshSessionOnce(): Promise<RefreshedSession | null> {
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = (async () => {
        const storedRefresh = await getStoredRefreshToken();
        if (!storedRefresh) return null;

        try {
            const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
                method: 'POST',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken: storedRefresh }),
            });

            if (!refreshRes.ok) {
                if (refreshRes.status === 401 || refreshRes.status === 403) {
                    await setStoredRefreshToken(null);
                }
                return null;
            }

            const refreshed = (await refreshRes.json()) as RefreshedSession;
            await setStoredToken(refreshed.accessToken);
            if (refreshed.refreshToken) {
                await setStoredRefreshToken(refreshed.refreshToken);
            }
            await setCachedSession({ user: refreshed.user, workspace: refreshed.workspace });
            for (const listener of tokenRefreshListeners) {
                listener(refreshed);
            }
            return refreshed;
        } catch {
            return null;
        }
    })().finally(() => {
        refreshInFlight = null;
    });

    return refreshInFlight;
}

export class ApiError extends Error {
    constructor(
        message: string,
        public readonly status: number,
        public readonly fieldErrors?: Record<string, string>,
    ) {
        super(message);
    }
}

export async function getStoredToken(): Promise<string | null> {
    try {
        const { value } = await Preferences.get({ key: TOKEN_KEY });
        return value;
    } catch {
        return window.localStorage.getItem(TOKEN_KEY);
    }
}

export async function setStoredToken(token: string | null): Promise<void> {
    try {
        if (token) {
            await Preferences.set({ key: TOKEN_KEY, value: token });
        } else {
            await Preferences.remove({ key: TOKEN_KEY });
        }
    } catch {
        if (token) window.localStorage.setItem(TOKEN_KEY, token);
        else window.localStorage.removeItem(TOKEN_KEY);
    }
}

export async function getStoredRefreshToken(): Promise<string | null> {
    try {
        const { value } = await Preferences.get({ key: REFRESH_TOKEN_KEY });
        return value;
    } catch {
        return window.localStorage.getItem(REFRESH_TOKEN_KEY);
    }
}

export async function setStoredRefreshToken(token: string | null): Promise<void> {
    try {
        if (token) {
            await Preferences.set({ key: REFRESH_TOKEN_KEY, value: token });
        } else {
            await Preferences.remove({ key: REFRESH_TOKEN_KEY });
        }
    } catch {
        if (token) window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
        else window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
}

export async function getCachedSession<T>(): Promise<T | null> {
    try {
        const { value } = await Preferences.get({ key: SESSION_KEY });
        return value ? (JSON.parse(value) as T) : null;
    } catch {
        const raw = window.localStorage.getItem(SESSION_KEY);
        return raw ? (JSON.parse(raw) as T) : null;
    }
}

export async function setCachedSession(session: unknown | null): Promise<void> {
    const serialized = session ? JSON.stringify(session) : null;
    try {
        if (serialized) await Preferences.set({ key: SESSION_KEY, value: serialized });
        else await Preferences.remove({ key: SESSION_KEY });
    } catch {
        if (serialized) window.localStorage.setItem(SESSION_KEY, serialized);
        else window.localStorage.removeItem(SESSION_KEY);
    }
}

export async function apiRequest<T>(
    path: string,
    options: {
        method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
        body?: unknown;
        token?: string | null;
        _retried?: boolean;
    } = {},
): Promise<T> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
    };

    if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }
    if (options.token) {
        headers.Authorization = `Bearer ${options.token}`;
    }

    const res = await fetch(`${API_BASE_URL}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (res.status === 401 && options.token && !options._retried && !path.startsWith('/auth/')) {
        const refreshed = await refreshSessionOnce();
        if (refreshed) {
            return apiRequest<T>(path, {
                ...options,
                token: refreshed.accessToken,
                _retried: true,
            });
        }
    }

    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
        json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
        json = null;
    }

    if (!res.ok) {
        const msg =
            (json && typeof json.message === 'string' && json.message) ||
            `Permintaan gagal (HTTP ${res.status})`;
        const fieldErrors =
            json && typeof json.errors === 'object' && json.errors !== null
                ? (json.errors as Record<string, string>)
                : undefined;
        throw new ApiError(msg, res.status, fieldErrors);
    }

    return json as T;
}
