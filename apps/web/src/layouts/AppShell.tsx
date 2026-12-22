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
import { type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SakuLogo } from '@/components/SakuLogo';
import { useAuth } from '@/context/AuthContext';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function AppShell({ children }: { children: ReactNode }) {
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
    const desktopNavItems = [
        { to: '/calculator', label: 'Kalkulator', mobileLabel: 'Hitung', icon: Calculator },
        { to: '/transactions', label: 'Buku Kas', mobileLabel: 'Kas', icon: Wallet },
        { to: '/estates', label: 'Kebun', mobileLabel: 'Kebun', icon: MapPin },
        ...(isForeman ? [] : [{ to: '/reports', label: 'Laporan', mobileLabel: 'Laporan', icon: BarChart3 }]),
    ];

    const mobileNavItems = [
        ...desktopNavItems,
        { to: '/settings', label: 'Akun & Sync', mobileLabel: 'Akun', icon: Settings },
    ];

    const isActive = (path: string) =>
        path === '/calculator'
            ? location.pathname === '/calculator' || location.pathname === '/'
            : location.pathname.startsWith(path);

    const syncPillLabel = !isOnline
        ? 'Offline'
        : !user
          ? 'Mode Lokal'
          : syncState === 'syncing'
            ? 'Menyinkron...'
            : pendingCount > 0
              ? `Sync (${pendingCount})`
              : 'Tersinkron';

    return (
        <div className="min-h-[100dvh] text-ink flex flex-col">
            {/* Desktop Floating Liquid Glass Top Header */}
            <header className="no-print hidden lg:block sticky top-0 z-30 pt-4 px-6">
                <div className="w-full max-w-[1360px] mx-auto flex items-center justify-between gap-4">
                    {/* Brand Capsule */}
                    <Link
                        to="/"
                        className="glass-pill inline-flex items-center gap-3 rounded-full pl-2 pr-5 py-1.5 min-w-0 hover:bg-white/75 transition-colors"
                    >
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/85 border border-white shadow-sm shrink-0 p-1">
                            <SakuLogo className="h-7 w-7" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-display font-extrabold text-base tracking-tight text-ink leading-tight truncate">SAKU</p>
                            <p className="text-[11px] font-medium text-ink-muted leading-tight truncate max-w-[160px]">
                                {workspace ? workspace.name : 'Sawit · Kas · Untung'}
                            </p>
                        </div>
                    </Link>

                    {/* Center Floating Liquid Glass Navigation Pill */}
                    <nav aria-label="Navigasi utama desktop" className="glass-pill rounded-full p-1.5 flex items-center gap-1">
                        {desktopNavItems.map((item) => {
                            const Icon = item.icon;
                            const active = isActive(item.to);
                            return (
                                <Link
                                    key={item.to}
                                    to={item.to}
                                    className={`nav-item-tactile inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold ${
                                        active
                                            ? 'glass-active-pill text-ink'
                                            : 'text-ink-muted hover:text-ink hover:bg-white/35'
                                    }`}
                                >
                                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                                    <span className="whitespace-nowrap">{item.label}</span>
                                </Link>
                            );
                        })}
                        <Link
                            to="/settings"
                            className={`nav-item-tactile inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold ${
                                isActive('/settings')
                                    ? 'glass-active-pill text-ink'
                                    : 'text-ink-muted hover:text-ink hover:bg-white/35'
                            }`}
                        >
                            <Settings className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                            <span className="whitespace-nowrap">Akun</span>
                        </Link>
                    </nav>

                    {/* Right Utility & Auth Capsules */}
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => (user ? void triggerSync() : navigate('/register'))}
                            title={user ? 'Klik untuk sinkronisasi sekarang' : 'Aktifkan backup cloud gratis'}
                            className={`glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
                                !isOnline
                                    ? 'text-amber-earth'
                                    : user && pendingCount === 0
                                      ? 'text-palm'
                                      : 'text-ink'
                            }`}
                        >
                            {!isOnline ? (
                                <CloudOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            ) : syncState === 'syncing' ? (
                                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={1.85} />
                            ) : (
                                <Cloud className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            )}
                            <span
                                className={`h-2 w-2 rounded-full shrink-0 animate-status-pulse ${
                                    !isOnline ? 'bg-amber-earth' : user && pendingCount === 0 ? 'bg-palm' : 'bg-sky-ink'
                                }`}
                            />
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

            {/* Mobile Top Header (Greeting + Circular Glass Action Icons) */}
            <header className="no-print sticky top-0 z-30 px-4 pt-3 pb-2 lg:hidden">
                <div className="glass-pill rounded-full px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <Link to="/" className="flex items-center gap-2.5 min-w-0 pl-0.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 border border-white shadow-sm shrink-0 p-1">
                            <SakuLogo className="h-7 w-7" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-display font-extrabold text-[15px] tracking-tight text-ink leading-tight truncate">
                                {user ? user.name.split(' ')[0] : 'SAKU'}
                            </p>
                            <p className="text-[11px] font-medium text-ink-muted leading-tight truncate">
                                {workspace ? workspace.name : syncPillLabel}
                            </p>
                        </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => (user ? void triggerSync() : navigate('/register'))}
                            aria-label={syncPillLabel}
                            className={`btn-glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[11px] font-bold cursor-pointer ${
                                !isOnline
                                    ? 'text-amber-earth'
                                    : user && pendingCount === 0
                                      ? 'text-palm'
                                      : 'text-ink'
                            }`}
                        >
                            {!isOnline ? (
                                <CloudOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            ) : syncState === 'syncing' ? (
                                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={1.85} />
                            ) : (
                                <Cloud className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                            )}
                            <span className="hidden xs:inline">{syncPillLabel}</span>
                        </button>

                        {installPrompt && (
                            <button
                                type="button"
                                onClick={handleInstallPwa}
                                aria-label="Pasang Aplikasi PWA"
                                className="btn-lime-accent inline-flex h-10 w-10 items-center justify-center rounded-full cursor-pointer"
                            >
                                <Download className="h-4 w-4" strokeWidth={2} />
                            </button>
                        )}

                        {!user && (
                            <Link
                                to="/login"
                                className="btn-primary-pill inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold"
                            >
                                <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
                                <span>Masuk</span>
                            </Link>
                        )}
                    </div>
                </div>
            </header>

            {/* Status & Flash Banners */}
            <div className="no-print w-full max-w-[1360px] mx-auto px-4 sm:px-6 pt-3 space-y-2.5 empty:hidden">
                {!isOnline && (
                    <div className="animate-pop-in glass-card rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-amber-earth border-amber-earth/20 bg-amber-soft/75">
                        <CloudOff className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                        <span>
                            Mode Offline aktif — Kalkulator, Buku Kas, Kebun, dan Laporan tetap berjalan 100% lokal dan akan sinkron otomatis saat sinyal kembali.
                        </span>
                    </div>
                )}

                {flash && (
                    <div
                        className={`animate-pop-in glass-card rounded-2xl px-4 py-3 flex items-center justify-between gap-2.5 text-sm font-semibold ${
                            flash.type === 'success'
                                ? 'bg-palm-soft/85 text-palm border-palm/20'
                                : 'bg-danger-soft/85 text-danger border-danger/20'
                        }`}
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            {flash.type === 'success' ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} />
                            ) : (
                                <XCircle className="h-4 w-4 shrink-0" strokeWidth={2} />
                            )}
                            <span className="break-words">{flash.text}</span>
                        </div>
                        <button
                            type="button"
                            onClick={clearFlash}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/50 cursor-pointer shrink-0"
                            aria-label="Tutup notifikasi"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}
            </div>

            {/* Main Workspace with smooth route transition */}
            <main
                key={location.pathname}
                className="animate-page-enter flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 pt-4 pb-28 lg:pt-6 lg:pb-12 min-w-0"
            >
                {children}
            </main>

            {/* Subtle Desktop Footer */}
            <footer className="no-print hidden lg:block w-full max-w-[1360px] mx-auto px-6 pb-8">
                <div className="flex items-center justify-between text-xs text-ink-muted border-t border-line pt-4">
                    <span>SAKU — Sawit, Analisis, Kas, Untung · Offline-First SaaS</span>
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

            {/* Mobile Signature Floating Liquid Glass Pill Bottom Navigation (Reference 2) */}
            <nav
                aria-label="Navigasi utama"
                className="no-print fixed inset-x-0 z-30 flex justify-center px-3 pointer-events-none lg:hidden"
                style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}
            >
                <div className="pointer-events-auto glass-pill rounded-full p-1.5 w-full max-w-[420px]">
                    <div
                        className={`grid gap-0.5 ${
                            mobileNavItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                        }`}
                    >
                        {mobileNavItems.map((item) => {
                            const Icon = item.icon;
                            const active = isActive(item.to);
                            return (
                                <Link
                                    key={item.to}
                                    to={item.to}
                                    className={`nav-item-tactile flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-h-[50px] rounded-full text-[10px] font-bold ${
                                        active
                                            ? 'glass-active-pill text-ink'
                                            : 'text-ink-muted hover:text-ink'
                                    }`}
                                >
                                    <Icon
                                        className={`h-[19px] w-[19px] shrink-0 ${active ? 'text-palm' : ''}`}
                                        strokeWidth={active ? 2.1 : 1.75}
                                    />
                                    <span className="truncate max-w-full leading-tight">{item.mobileLabel}</span>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </nav>
        </div>
    );
}
