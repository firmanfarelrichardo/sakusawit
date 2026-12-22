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
    Sprout,
    Wallet,
    X,
    XCircle,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
    const navItems = [
        { to: '/', label: 'Kalkulator', icon: Calculator },
        { to: '/transactions', label: 'Buku Kas', icon: Wallet },
        { to: '/estates', label: 'Kebun', icon: MapPin },
        ...(isForeman ? [] : [{ to: '/reports', label: 'Laporan', icon: BarChart3 }]),
    ];

    const isActive = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname.startsWith(path));

    const syncPillLabel = !isOnline
        ? 'Offline (Lokal)'
        : !user
          ? 'Mode Lokal'
          : syncState === 'syncing'
            ? 'Menyinkronkan...'
            : pendingCount > 0
              ? `Menunggu Sync (${pendingCount})`
              : 'Tersinkron Cloud';

    return (
        <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col lg:flex-row">
            {/* Desktop Sidebar */}
            <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-r border-line bg-surface">
                <div className="flex items-center gap-3 px-6 py-5 border-b border-line">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-palm text-white shrink-0">
                        <Sprout className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="font-bold text-base tracking-tight text-ink truncate">SAKU</p>
                        <p className="text-xs text-ink-muted truncate">
                            {workspace ? workspace.name : 'Sawit · Analisis · Kas · Untung'}
                        </p>
                    </div>
                </div>

                <nav className="flex-1 px-3 py-4 space-y-1">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.to);
                        return (
                            <Link
                                key={item.to}
                                to={item.to}
                                className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-colors ${
                                    active
                                        ? 'bg-palm-soft text-palm'
                                        : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                                }`}
                            >
                                <Icon className="h-5 w-5 shrink-0" />
                                <span className="truncate">{item.label}</span>
                            </Link>
                        );
                    })}

                    <Link
                        to="/settings"
                        className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-colors ${
                            isActive('/settings')
                                ? 'bg-palm-soft text-palm'
                                : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                        }`}
                    >
                        <Settings className="h-5 w-5 shrink-0" />
                        <span className="truncate">Akun & Sync</span>
                    </Link>
                </nav>

                <div className="p-4 border-t border-line space-y-3">
                    {/* Sync Status Pill */}
                    <button
                        type="button"
                        onClick={() => (user ? void triggerSync() : navigate('/register'))}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
                            !isOnline
                                ? 'border-amber-earth/30 bg-amber-soft text-amber-earth'
                                : user && pendingCount === 0
                                  ? 'border-palm/25 bg-palm-soft text-palm'
                                  : 'border-line bg-surface-muted text-ink'
                        }`}
                    >
                        <span className="inline-flex items-center gap-1.5 truncate">
                            {!isOnline ? (
                                <CloudOff className="h-3.5 w-3.5 shrink-0" />
                            ) : syncState === 'syncing' ? (
                                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                            ) : (
                                <Cloud className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="truncate">{syncPillLabel}</span>
                        </span>
                        {user && isOnline && <RefreshCw className="h-3 w-3 shrink-0 opacity-70" />}
                    </button>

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

                    {user ? (
                        <div className="space-y-2">
                            <div className="rounded-xl bg-surface-muted px-3 py-2.5 min-w-0">
                                <p className="text-sm font-semibold text-ink truncate">{user.name}</p>
                                <p className="text-xs text-ink-muted truncate">{user.email}</p>
                            </div>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="w-full flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
                            >
                                <LogOut className="h-4 w-4" />
                                Keluar
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <Link
                                to="/register"
                                className="w-full flex items-center justify-center gap-2 rounded-xl bg-palm px-3 py-2.5 text-sm font-semibold text-white hover:bg-palm-hover transition-colors"
                            >
                                Backup Cloud Gratis
                            </Link>
                            <Link
                                to="/login"
                                className="w-full flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
                            >
                                <LogIn className="h-4 w-4" />
                                Masuk Akun
                            </Link>
                        </div>
                    )}

                    <div className="flex items-center justify-center gap-2 pt-1 text-[11px] text-ink-muted">
                        <Link to="/privacy-policy" className="hover:text-ink hover:underline">Privasi</Link>
                        <span>·</span>
                        <Link to="/terms" className="hover:text-ink hover:underline">Ketentuan</Link>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <div className="flex-1 flex flex-col min-w-0">
                {/* Mobile Header */}
                <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-surface/95 backdrop-blur px-4 py-3 lg:hidden">
                    <Link to="/" className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-palm text-white shrink-0">
                            <Sprout className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-bold text-sm tracking-tight text-ink truncate">SAKU</p>
                            <p className="text-[11px] text-ink-muted truncate">{syncPillLabel}</p>
                        </div>
                    </Link>

                    <div className="flex items-center gap-2 shrink-0">
                        {!isOnline && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-semibold text-amber-earth">
                                <CloudOff className="h-3.5 w-3.5" />
                                Offline
                            </span>
                        )}
                        <Link
                            to={user ? '/settings' : '/login'}
                            className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
                                user
                                    ? 'border border-line bg-surface text-ink'
                                    : 'bg-palm text-white'
                            }`}
                        >
                            {user ? (
                                <>
                                    <Settings className="h-4 w-4 text-ink-muted" />
                                    <span>Akun</span>
                                </>
                            ) : (
                                <>
                                    <LogIn className="h-4 w-4" />
                                    <span>Masuk</span>
                                </>
                            )}
                        </Link>
                    </div>
                </header>

                {/* Status / Flash Banners */}
                <div className="no-print w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-2.5 empty:hidden">
                    {!isOnline && (
                        <div className="flex items-center gap-2.5 rounded-xl border border-amber-earth/25 bg-amber-soft px-4 py-3 text-sm text-amber-earth">
                            <CloudOff className="h-4 w-4 shrink-0" />
                            <span>
                                Mode Offline aktif — seluruh menu (Kalkulator, Buku Kas, Kebun, Laporan) tetap berfungsi 100% secara lokal dan akan sinkron otomatis saat sinyal kembali.
                            </span>
                        </div>
                    )}

                    {flash && (
                        <div
                            className={`flex items-center justify-between gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
                                flash.type === 'success'
                                    ? 'border-palm/25 bg-palm-soft text-palm'
                                    : 'border-danger/25 bg-danger-soft text-danger'
                            }`}
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                {flash.type === 'success' ? (
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                ) : (
                                    <XCircle className="h-4 w-4 shrink-0" />
                                )}
                                <span className="break-words">{flash.text}</span>
                            </div>
                            <button
                                type="button"
                                onClick={clearFlash}
                                className="p-1 opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                                aria-label="Tutup notifikasi"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    )}
                </div>

                <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10 min-w-0">
                    {children}
                </main>
            </div>

            {/* Mobile Fixed Bottom Navigation */}
            <nav
                aria-label="Navigasi utama"
                className="no-print fixed bottom-0 inset-x-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
                style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
                <div className="grid grid-cols-4">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.to);
                        return (
                            <Link
                                key={item.to}
                                to={item.to}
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
