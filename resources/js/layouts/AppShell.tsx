import { Link, router, usePage } from '@inertiajs/react';
import {
    BarChart3,
    Calculator,
    CheckCircle2,
    CloudOff,
    Download,
    LogIn,
    LogOut,
    MapPin,
    RefreshCw,
    Settings,
    Sprout,
    Wallet,
    XCircle,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { loadOfflineQueue, removeOfflineHarvest, type OfflineQueuedHarvest } from '@/lib/storage';
import type { SharedPageProps } from '@/types/sawit';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppShellProps {
    children: ReactNode;
    title?: string;
}

export default function AppShell({ children }: AppShellProps) {
    const { auth, flash } = usePage<SharedPageProps>().props;
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
    const [isOnline, setIsOnline] = useState<boolean>(() =>
        typeof navigator !== 'undefined' ? navigator.onLine : true,
    );
    const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedHarvest[]>([]);
    const [isSyncing, setIsSyncing] = useState(false);
    const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

    useEffect(() => {
        setOfflineQueue(loadOfflineQueue());

        const onOnline = () => setIsOnline(true);
        const onOffline = () => setIsOnline(false);
        const onInstallPrompt = (event: Event) => {
            event.preventDefault();
            setInstallPrompt(event as BeforeInstallPromptEvent);
        };

        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        window.addEventListener('beforeinstallprompt', onInstallPrompt);

        return () => {
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
            window.removeEventListener('beforeinstallprompt', onInstallPrompt);
        };
    }, []);

    const syncOfflineQueue = () => {
        if (!auth.user || !isOnline || isSyncing) return;
        const queue = loadOfflineQueue();
        if (queue.length === 0) return;

        setIsSyncing(true);
        const first = queue[0];
        router.post('/harvests', first.payload, {
            preserveScroll: true,
            onSuccess: () => {
                const remaining = removeOfflineHarvest(first.idempotency_key);
                setOfflineQueue(remaining);
                setIsSyncing(false);
            },
            onError: () => {
                setIsSyncing(false);
            },
        });
    };

    const handleInstallPwa = async () => {
        if (!installPrompt) return;
        await installPrompt.prompt();
        await installPrompt.userChoice;
        setInstallPrompt(null);
    };

    const navItems = [
        { href: '/', label: 'Kalkulator', icon: Calculator, requireAuth: false },
        { href: '/transactions', label: 'Buku Kas', icon: Wallet, requireAuth: true },
        { href: '/estates', label: 'Kebun', icon: MapPin, requireAuth: true },
        { href: '/reports', label: 'Laporan', icon: BarChart3, requireAuth: true },
    ];

    const isActive = (href: string) => {
        if (href === '/') return currentPath === '/';
        return currentPath.startsWith(href);
    };

    return (
        <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col lg:flex-row">
            {/* Desktop Sidebar */}
            <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-r border-line bg-surface">
                <div className="flex items-center gap-3 px-6 py-5 border-b border-line">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-palm text-white shrink-0">
                        <Sprout className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="font-bold text-base tracking-tight text-ink truncate">SawitKalkulator</p>
                        <p className="text-xs text-ink-muted truncate">
                            {auth.workspace ? auth.workspace.name : 'Kalkulator TBS Publik'}
                        </p>
                    </div>
                </div>

                <nav className="flex-1 px-3 py-4 space-y-1">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);
                        const target = item.requireAuth && !auth.user ? '/login' : item.href;

                        return (
                            <Link
                                key={item.href}
                                href={target}
                                className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-colors ${
                                    active
                                        ? 'bg-palm-soft text-palm'
                                        : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                                }`}
                            >
                                <Icon className="h-5 w-5 shrink-0" />
                                <span className="truncate">{item.label}</span>
                                {item.requireAuth && !auth.user && (
                                    <span className="ml-auto rounded-md bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">
                                        Akun
                                    </span>
                                )}
                            </Link>
                        );
                    })}

                    {auth.user && (
                        <Link
                            href="/settings"
                            className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-colors ${
                                isActive('/settings')
                                    ? 'bg-palm-soft text-palm'
                                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                            }`}
                        >
                            <Settings className="h-5 w-5 shrink-0" />
                            <span className="truncate">Akun & Privasi</span>
                        </Link>
                    )}
                </nav>

                <div className="p-4 border-t border-line space-y-3">
                    {installPrompt && (
                        <button
                            type="button"
                            onClick={handleInstallPwa}
                            className="w-full flex items-center justify-center gap-2 rounded-xl border border-palm/30 bg-palm-soft px-3 py-2.5 text-xs font-semibold text-palm hover:bg-palm hover:text-white transition-colors cursor-pointer"
                        >
                            <Download className="h-4 w-4" />
                            Pasang Aplikasi (PWA)
                        </button>
                    )}

                    {auth.user ? (
                        <div className="space-y-2">
                            <div className="rounded-xl bg-surface-muted px-3 py-2.5 min-w-0">
                                <p className="text-sm font-semibold text-ink truncate">{auth.user.name}</p>
                                <p className="text-xs text-ink-muted truncate">{auth.user.email}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => router.post('/logout')}
                                className="w-full flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
                            >
                                <LogOut className="h-4 w-4" />
                                Keluar
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <Link
                                href="/register"
                                className="w-full flex items-center justify-center gap-2 rounded-xl bg-palm px-3 py-2.5 text-sm font-semibold text-white hover:bg-palm-hover transition-colors"
                            >
                                Daftar Gratis
                            </Link>
                            <Link
                                href="/login"
                                className="w-full flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
                            >
                                <LogIn className="h-4 w-4" />
                                Masuk Akun
                            </Link>
                        </div>
                    )}
                </div>
            </aside>

            {/* Main Content Column */}
            <div className="flex-1 flex flex-col min-w-0">
                {/* Mobile Top Header */}
                <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-surface/95 backdrop-blur px-4 py-3 lg:hidden">
                    <Link href="/" className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-palm text-white shrink-0">
                            <Sprout className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-bold text-sm tracking-tight text-ink truncate">SawitKalkulator</p>
                            <p className="text-[11px] text-ink-muted truncate">
                                {auth.workspace ? auth.workspace.name : 'Hitung TBS & Kas Kebun'}
                            </p>
                        </div>
                    </Link>

                    <div className="flex items-center gap-2 shrink-0">
                        {!isOnline && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-semibold text-amber-earth">
                                <CloudOff className="h-3.5 w-3.5" />
                                Offline
                            </span>
                        )}

                        {auth.user ? (
                            <Link
                                href="/settings"
                                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink"
                            >
                                <Settings className="h-4 w-4 text-ink-muted" />
                                <span>Akun</span>
                            </Link>
                        ) : (
                            <Link
                                href="/login"
                                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-palm px-3.5 text-xs font-semibold text-white"
                            >
                                <LogIn className="h-4 w-4" />
                                <span>Masuk</span>
                            </Link>
                        )}
                    </div>
                </header>

                {/* Status Banners (Offline / Queue / Flash) */}
                <div className="no-print w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-2.5 empty:hidden">
                    {!isOnline && (
                        <div className="flex items-center gap-2.5 rounded-xl border border-amber-earth/25 bg-amber-soft px-4 py-3 text-sm text-amber-earth">
                            <CloudOff className="h-4 w-4 shrink-0" />
                            <span>
                                Mode Offline aktif. Kalkulator TBS tetap berjalan penuh; catatan panen bisa disimpan ke antrean lokal.
                            </span>
                        </div>
                    )}

                    {auth.user && offlineQueue.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-palm/25 bg-palm-soft px-4 py-3 text-sm text-palm">
                            <span className="font-medium">
                                Ada {offlineQueue.length} catatan panen offline menunggu sinkronisasi.
                            </span>
                            <button
                                type="button"
                                disabled={!isOnline || isSyncing}
                                onClick={syncOfflineQueue}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-palm px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                                {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
                            </button>
                        </div>
                    )}

                    {flash.success && (
                        <div className="flex items-center gap-2.5 rounded-xl border border-palm/25 bg-palm-soft px-4 py-3 text-sm font-medium text-palm">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>{flash.success}</span>
                        </div>
                    )}

                    {flash.error && (
                        <div className="flex items-center gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
                            <XCircle className="h-4 w-4 shrink-0" />
                            <span>{flash.error}</span>
                        </div>
                    )}
                </div>

                {/* Main Viewport */}
                <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10 min-w-0">
                    {children}
                </main>
            </div>

            {/* Mobile Bottom Navigation */}
            <nav
                aria-label="Navigasi utama"
                className="no-print fixed bottom-0 inset-x-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
                style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
                <div className="grid grid-cols-4">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);
                        const target = item.requireAuth && !auth.user ? '/login' : item.href;

                        return (
                            <Link
                                key={item.href}
                                href={target}
                                className={`flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] text-[11px] font-semibold transition-colors ${
                                    active ? 'text-palm' : 'text-ink-muted'
                                }`}
                            >
                                <Icon className="h-5 w-5" />
                                <span className="truncate max-w-full px-1">{item.label}</span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}
