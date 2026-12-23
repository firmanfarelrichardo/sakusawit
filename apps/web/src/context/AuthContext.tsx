import { Network } from '@capacitor/network';
import type { AuthSessionDto, AuthUserDto, WorkspaceDto } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { localDb } from '@/db/localDb';
import { ensureLocalBootstrap } from '@/db/localRepo';
import {
    apiRequest,
    getCachedSession,
    getStoredToken,
    setCachedSession,
    setStoredRefreshToken,
    setStoredToken,
} from '@/lib/apiClient';
import { refreshPublicPricesFromCloud, runDeltaSync } from '@/sync/syncEngine';

export type SyncBannerState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface AuthContextValue {
    ready: boolean;
    user: AuthUserDto | null;
    workspace: WorkspaceDto | null;
    accessToken: string | null;
    isOnline: boolean;
    syncState: SyncBannerState;
    pendingCount: number;
    flash: { type: 'success' | 'error'; text: string } | null;
    showFlash: (type: 'success' | 'error', text: string) => void;
    clearFlash: () => void;
    applySession: (session: AuthSessionDto, flashMessage?: string) => Promise<void>;
    updateLocalSession: (user: AuthUserDto, workspace: WorkspaceDto) => Promise<void>;
    logout: () => Promise<void>;
    triggerSync: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [ready, setReady] = useState(false);
    const [user, setUser] = useState<AuthUserDto | null>(null);
    const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
    const [accessToken, setAccessToken] = useState<string | null>(null);
    const [isOnline, setIsOnline] = useState<boolean>(() =>
        typeof navigator !== 'undefined' ? navigator.onLine : true,
    );
    const [syncState, setSyncState] = useState<SyncBannerState>('idle');
    const [flash, setFlash] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const pendingCount =
        useLiveQuery(async () => {
            const [e, c, h, t, p] = await Promise.all([
                localDb.estates.where('syncStatus').equals('pending').count(),
                localDb.categories.where('syncStatus').equals('pending').count(),
                localDb.harvests.where('syncStatus').equals('pending').count(),
                localDb.transactions.where('syncStatus').equals('pending').count(),
                localDb.priceReferences.where('syncStatus').equals('pending').count(),
            ]);
            return e + c + h + t + p;
        }, []) ?? 0;

    const showFlash = useCallback((type: 'success' | 'error', text: string) => {
        setFlash({ type, text });
    }, []);

    const clearFlash = useCallback(() => setFlash(null), []);

    useEffect(() => {
        if (!flash) return;
        const ms = flash.type === 'success' ? 4200 : 6500;
        const timer = window.setTimeout(() => setFlash(null), ms);
        return () => window.clearTimeout(timer);
    }, [flash]);

    const triggerSyncWithToken = useCallback(async (token: string | null, onlineNow: boolean) => {
        if (!token) return;
        if (!onlineNow) {
            setSyncState('offline');
            return;
        }
        setSyncState('syncing');
        try {
            await runDeltaSync(token);
            setSyncState('synced');
        } catch {
            setSyncState('error');
        }
    }, []);

    const triggerSync = useCallback(async () => {
        await triggerSyncWithToken(accessToken, isOnline);
    }, [accessToken, isOnline, triggerSyncWithToken]);

    useEffect(() => {
        let mounted = true;
        (async () => {
            await ensureLocalBootstrap();
            const [token, cached] = await Promise.all([
                getStoredToken(),
                getCachedSession<{ user: AuthUserDto; workspace: WorkspaceDto }>(),
            ]);

            if (!mounted) return;
            if (token && cached) {
                setAccessToken(token);
                setUser(cached.user);
                setWorkspace(cached.workspace);
            }
            setReady(true);

            const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
            if (online) {
                if (token) {
                    try {
                        const me = await apiRequest<{ user: AuthUserDto; workspace: WorkspaceDto }>('/auth/me', {
                            token,
                        });
                        if (mounted) {
                            setUser(me.user);
                            setWorkspace(me.workspace);
                            await setCachedSession(me);
                            await triggerSyncWithToken(token, true);
                        }
                    } catch {
                        // Offline or token expired — keep local data accessible
                    }
                } else {
                    await refreshPublicPricesFromCloud();
                }
            }
        })();

        const onOnline = () => setIsOnline(true);
        const onOffline = () => {
            setIsOnline(false);
            setSyncState('offline');
        };
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);

        let removeCapListener: (() => void) | undefined;
        Network.addListener('networkStatusChange', (status) => {
            setIsOnline(status.connected);
            if (!status.connected) setSyncState('offline');
        })
            .then((handle) => {
                removeCapListener = () => {
                    void handle.remove();
                };
            })
            .catch(() => {
                // Web fallback already handled above
            });

        return () => {
            mounted = false;
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
            removeCapListener?.();
        };
    }, [triggerSyncWithToken]);

    // Auto-sync whenever coming back online or new pending records exist while logged in
    useEffect(() => {
        if (ready && accessToken && isOnline && pendingCount > 0 && syncState !== 'syncing') {
            const timer = window.setTimeout(() => {
                void triggerSyncWithToken(accessToken, true);
            }, 600);
            return () => window.clearTimeout(timer);
        }
    }, [ready, accessToken, isOnline, pendingCount, syncState, triggerSyncWithToken]);

    const applySession = useCallback(
        async (session: AuthSessionDto, flashMessage?: string) => {
            await setStoredToken(session.accessToken);
            if (session.refreshToken) {
                await setStoredRefreshToken(session.refreshToken);
            }
            await setCachedSession({ user: session.user, workspace: session.workspace });
            // Clear cursor so first sync after login pulls full account state + pushes local guest data
            await localDb.syncMeta.delete('last_synced_at');
            setAccessToken(session.accessToken);
            setUser(session.user);
            setWorkspace(session.workspace);
            if (flashMessage) showFlash('success', flashMessage);
            await triggerSyncWithToken(session.accessToken, isOnline);
        },
        [isOnline, showFlash, triggerSyncWithToken],
    );

    const updateLocalSession = useCallback(async (nextUser: AuthUserDto, nextWorkspace: WorkspaceDto) => {
        setUser(nextUser);
        setWorkspace(nextWorkspace);
        await setCachedSession({ user: nextUser, workspace: nextWorkspace });
    }, []);

    const logout = useCallback(async () => {
        if (accessToken && isOnline) {
            try {
                await apiRequest('/auth/logout', { method: 'POST', token: accessToken });
            } catch {
                // Ignore network failure on logout
            }
        }
        await setStoredToken(null);
        await setStoredRefreshToken(null);
        await setCachedSession(null);
        await localDb.syncMeta.delete('last_synced_at');
        setAccessToken(null);
        setUser(null);
        setWorkspace(null);
        setSyncState('idle');
        showFlash('success', 'Anda telah keluar. Data lokal perangkat tetap tersedia dalam mode tamu.');
    }, [accessToken, isOnline, showFlash]);

    return (
        <AuthContext.Provider
            value={{
                ready,
                user,
                workspace,
                accessToken,
                isOnline,
                syncState,
                pendingCount,
                flash,
                showFlash,
                clearFlash,
                applySession,
                updateLocalSession,
                logout,
                triggerSync,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}
