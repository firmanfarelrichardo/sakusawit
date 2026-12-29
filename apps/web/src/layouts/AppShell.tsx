import {
    BarChart3,
    Calculator,
    CheckCircle2,
    Cloud,
    CloudOff,
    Download,
    LogIn,
    LogOut,
    MapPin,
    RefreshCw,
    Settings,
    Wallet,
    X,
    XCircle,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LiquidNavBar, type LiquidNavItem } from '@/components/LiquidNavBar';
import { SakuLogo } from '@/components/SakuLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/context/AuthContext';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function AppShell({ children }: { children?: ReactNode }) {
    const {
        user,
        workspace,
        isOnline,
        syncState,
        pendingCount,
        flash,
        clearFlash,
        logout,
        triggerSync,
    } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

    useEffect(() => {
        const handler = (event: Event) => {
            event.preventDefault();
            setInstallPrompt(event as BeforeInstallPromptEvent);
        };
        window.addEventListener('beforeinstallprompt', handler);
        return () => window.removeEventListener('beforeinstallprompt', handler);
    }, []);

    const handleInstallPwa = async () => {
        if (!installPrompt) return;
        await installPrompt.prompt();
        await installPrompt.userChoice;
        setInstallPrompt(null);
    };

    const handleLogout = async () => {
        await logout();
        navigate('/');
    };

    const isForeman = workspace?.role === 'foreman';
    const navItems = useMemo<LiquidNavItem[]>(
        () => [
            { to: '/calculator', label: 'Kalkulator', mobileLabel: 'Hitung', icon: Calculator },
            { to: '/transactions', label: 'Buku Kas', mobileLabel: 'Kas', icon: Wallet },
            { to: '/estates', label: 'Kebun', mobileLabel: 'Kebun', icon: MapPin },
            ...(isForeman ? [] : [{ to: '/reports', label: 'Laporan', mobileLabel: 'Laporan', icon: BarChart3 }]),
            { to: '/settings', label: 'Akun', mobileLabel: 'Akun', icon: Settings },
        ],
        [isForeman],
    );

    const activeIndex = useMemo(() => {
        return navItems.findIndex((item) => location.pathname.startsWith(item.to));
    }, [navItems, location.pathname]);

    const prevIndexRef = useRef<number>(activeIndex);
    const routeAnimClass =
        activeIndex >= 0 && prevIndexRef.current >= 0 && activeIndex !== prevIndexRef.current
            ? activeIndex > prevIndexRef.current
                ? 'animate-route-forward'
                : 'animate-route-backward'
            : 'animate-page-enter';

    useEffect(() => {
        prevIndexRef.current = activeIndex;
    }, [activeIndex]);

    const syncPillLabel = !isOnline
        ? 'Offline'
        : !user
          ? 'Mode Lokal'
          : syncState === 'syncing'
            ? 'Menyinkron...'
            : syncState === 'error'
              ? 'Gagal Sync'
              : pendingCount > 0
                ? `Sync (${pendingCount})`
                : 'Tersinkron';

    const syncPillToneClass = !isOnline
        ? 'text-amber-earth'
        : !user
          ? 'text-ink'
          : syncState === 'error'
            ? 'text-danger'
            : pendingCount === 0
              ? 'text-palm'
              : 'text-ink';

    return (
        <div className="min-h-[100dvh] text-ink flex flex-col overflow-x-clip">
            {/* Desktop Floating Liquid Glass Top Header */}
            <header className="no-print hidden lg:block sticky top-0 z-30 pt-4 px-6">
                <div className="w-full max-w-[1360px] mx-auto flex items-center justify-between gap-4">
                    {/* Brand Capsule */}
                    <Link
                        to="/"
                        className="glass-pill inline-flex items-center gap-3 rounded-full pl-2 pr-5 py-1.5 min-w-0 hover:bg-white/75 dark:hover:bg-white/10 transition-colors"
                    >
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2FAF5]/95 border border-white/90 shadow-sm shrink-0 p-1">
                            <SakuLogo className="h-7 w-7" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-display font-extrabold text-base tracking-tight text-ink leading-tight truncate">
                                SAKU
                            </p>
                            <p className="text-[11px] font-medium text-ink-muted leading-tight truncate max-w-[210px]">
                                Sawit, Analisis, Kas, Untung
                            </p>
                        </div>
                    </Link>

                    {/* Center Apple Liquid Glass Sliding Pill Navigation */}
                    <LiquidNavBar
                        items={navItems}
                        activeIndex={activeIndex}
                        variant="desktop"
                        ariaLabel="Navigasi utama desktop"
                    />

                    {/* Right Utility & Auth Capsules */}
                    <div className="flex items-center gap-2 shrink-0">
                        <ThemeToggle />

                        <button
                            type="button"
                            onClick={() => (user ? void triggerSync() : navigate('/register'))}
                            title={
                                user
                                    ? 'Sinkronisasi otomatis aktif — klik untuk sinkron sekarang'
                                    : 'Aktifkan backup cloud gratis'
                            }
                            className={`glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${syncPillToneClass}`}
                        >
                            {!isOnline ? (
                                <CloudOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            ) : syncState === 'syncing' ? (
                                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={1.85} />
                            ) : (
                                <Cloud className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            )}
                            <span className="whitespace-nowrap">{syncPillLabel}</span>
                        </button>

                        {installPrompt && (
                            <button
                                type="button"
                                onClick={handleInstallPwa}
                                className="btn-lime-accent inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold cursor-pointer"
                            >
                                <Download className="h-3.5 w-3.5" strokeWidth={2} />
                                <span>Pasang</span>
                            </button>
                        )}

                        {user ? (
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-ink-muted hover:text-ink cursor-pointer"
                                title={`Keluar (${user.email})`}
                            >
                                <LogOut className="h-3.5 w-3.5" strokeWidth={1.85} />
                                <span>Keluar</span>
                            </button>
                        ) : (
                            <Link
                                to="/login"
                                className="btn-primary-pill inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold"
                            >
                                <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
                                <span>Masuk</span>
                            </Link>
                        )}
                    </div>
                </div>
            </header>

            {/* Mobile & Tablet Top Header */}
            <header className="no-print sticky top-0 z-30 px-3 pt-3 pb-2 lg:hidden">
                <div className="glass-pill rounded-full px-2 py-1.5 flex items-center justify-between gap-1.5 min-w-0">
                    <Link to="/" className="flex items-center gap-2 min-w-0 flex-1 pl-0.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2FAF5]/95 border border-white/90 shadow-sm shrink-0 p-1">
                            <SakuLogo className="h-7 w-7" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-display font-extrabold text-sm tracking-tight text-ink leading-tight truncate">
                                SAKU
                            </p>
                            <p className="hidden min-[380px]:block text-[11px] font-medium text-ink-muted leading-tight truncate">
                                Sawit, Analisis, Kas, Untung
                            </p>
                        </div>
                    </Link>

                    <div className="flex items-center gap-1 shrink-0">
                        <ThemeToggle className="!h-9 !w-9" />

                        <button
                            type="button"
                            onClick={() => (user ? void triggerSync() : navigate('/register'))}
                            aria-label={syncPillLabel}
                            title={
                                user
                                    ? 'Sinkronisasi otomatis aktif — ketuk untuk sinkron sekarang'
                                    : 'Aktifkan backup cloud gratis'
                            }
                            className={`btn-glass-pill inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-2.5 sm:px-3 text-[11px] font-bold cursor-pointer ${syncPillToneClass}`}
                        >
                            {!isOnline ? (
                                <CloudOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            ) : syncState === 'syncing' ? (
                                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={1.85} />
                            ) : (
                                <Cloud className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            )}
                            <span className="whitespace-nowrap">{syncPillLabel}</span>
                        </button>

                        {installPrompt && (
                            <button
                                type="button"
                                onClick={handleInstallPwa}
                                aria-label="Pasang Aplikasi PWA"
                                className="btn-lime-accent inline-flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
                            >
                                <Download className="h-4 w-4" strokeWidth={2} />
                            </button>
                        )}

                        {!user && (
                            <Link
                                to="/login"
                                className="btn-primary-pill inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-bold"
                            >
                                <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
                                <span>Masuk</span>
                            </Link>
                        )}
                    </div>
                </div>
            </header>

            {/* Floating Top-Center Toast Notification (portaled above all modals) */}
            {flash &&
                createPortal(
                    <div
                        role="status"
                        aria-live="polite"
                        className="no-print fixed left-1/2 -translate-x-1/2 z-[110] w-[calc(100vw-1.5rem)] max-w-md pointer-events-none"
                        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 4.75rem)' }}
                    >
                        <div
                            className={`pointer-events-auto animate-pop-in rounded-2xl border backdrop-blur-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm font-semibold shadow-[0_18px_42px_-12px_rgba(4,6,12,0.42)] ${
                                flash.type === 'success'
                                    ? 'bg-white/95 dark:bg-[#171c26]/95 text-palm border-palm/30'
                                    : 'bg-white/95 dark:bg-[#22161b]/95 text-danger border-danger/30'
                            }`}
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full shrink-0 ${
                                        flash.type === 'success' ? 'bg-palm-soft text-palm' : 'bg-danger-soft text-danger'
                                    }`}
                                >
                                    {flash.type === 'success' ? (
                                        <CheckCircle2 className="h-4 w-4" strokeWidth={2.2} />
                                    ) : (
                                        <XCircle className="h-4 w-4" strokeWidth={2.2} />
                                    )}
                                </span>
                                <span className="break-words text-xs sm:text-sm leading-snug text-ink">
                                    {flash.text}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={clearFlash}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-surface-muted dark:hover:bg-white/10 cursor-pointer shrink-0"
                                aria-label="Tutup notifikasi"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>,
                    document.body,
                )}

            {/* Offline Status Banner */}
            <div className="no-print w-full max-w-[1360px] mx-auto px-4 sm:px-6 pt-3 space-y-2.5 empty:hidden">
                {!isOnline && (
                    <div className="animate-pop-in glass-card rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-amber-earth border-amber-earth/20 bg-amber-soft/75">
                        <CloudOff className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                        <span>
                            Mode Offline aktif — Kalkulator, Buku Kas, Kebun, dan Laporan tetap berjalan 100% lokal dan akan sinkron otomatis saat sinyal kembali.
                        </span>
                    </div>
                )}
            </div>

            {/* Main Workspace with directional Apple Liquid Glass route slide */}
            <main
                key={location.pathname}
                className={`${routeAnimClass} flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 pt-4 pb-28 lg:pt-6 lg:pb-12 min-w-0`}
            >
                {children ?? <Outlet />}
            </main>

            {/* Subtle Desktop Footer */}
            <footer className="no-print hidden lg:block w-full max-w-[1360px] mx-auto px-6 pb-8">
                <div className="flex items-center justify-between text-xs text-ink-muted border-t border-line pt-4">
                    <span>SAKU — Sawit, Analisis, Kas, Untung</span>
                    <div className="flex items-center gap-4">
                        <Link to="/privacy-policy" className="hover:text-ink transition-colors">
                            Kebijakan Privasi
                        </Link>
                        <Link to="/terms" className="hover:text-ink transition-colors">
                            Ketentuan Layanan
                        </Link>
                    </div>
                </div>
            </footer>

            {/* Mobile & Tablet Floating Apple Liquid Glass Pill Bottom Navigation */}
            <div
                className="no-print fixed inset-x-0 z-30 flex justify-center px-3 pointer-events-none lg:hidden"
                style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}
            >
                <LiquidNavBar
                    items={navItems}
                    activeIndex={activeIndex}
                    variant="mobile"
                    ariaLabel="Navigasi utama"
                />
            </div>
        </div>
    );
}
