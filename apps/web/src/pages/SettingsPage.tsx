import type { AuthUserDto, WorkspaceDto } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Cloud, Download, LogIn, LogOut, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { localDb } from '@/db/localDb';
import { ApiError, apiRequest } from '@/lib/apiClient';
import AppShell from '@/layouts/AppShell';

export default function SettingsPage() {
    const {
        user,
        workspace,
        accessToken,
        isOnline,
        syncState,
        pendingCount,
        showFlash,
        updateLocalSession,
        logout,
        triggerSync,
    } = useAuth();
    const navigate = useNavigate();

    const stats = useLiveQuery(async () => {
        const [estates, harvests, transactions] = await Promise.all([
            localDb.estates.filter((e) => !e.deletedAt).count(),
            localDb.harvests.filter((h) => !h.deletedAt).count(),
            localDb.transactions.filter((t) => !t.deletedAt).count(),
        ]);
        return { estates, harvests, transactions };
    }, []) ?? { estates: 0, harvests: 0, transactions: 0 };

    const [name, setName] = useState(user?.name ?? '');
    const [phone, setPhone] = useState(user?.phone ?? '');
    const [workspaceName, setWorkspaceName] = useState(workspace?.name ?? '');
    const [defaultRegion, setDefaultRegion] = useState(workspace?.defaultRegion ?? '');
    const [savingProfile, setSavingProfile] = useState(false);

    const [showDelete, setShowDelete] = useState(false);
    const [deletePassword, setDeletePassword] = useState('');
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (user) {
            setName(user.name);
            setPhone(user.phone ?? '');
        }
        if (workspace) {
            setWorkspaceName(workspace.name);
            setDefaultRegion(workspace.defaultRegion ?? '');
        }
    }, [user, workspace]);

    const handleProfileSave = async (e: FormEvent) => {
        e.preventDefault();
        if (!accessToken) return;
        setSavingProfile(true);
        try {
            const res = await apiRequest<{ user: AuthUserDto; workspace: WorkspaceDto }>('/settings/profile', {
                method: 'PUT',
                token: accessToken,
                body: { name, phone: phone || null, workspaceName, defaultRegion: defaultRegion || null },
            });
            await updateLocalSession(res.user, res.workspace);
            showFlash('success', 'Profil dan informasi kebun diperbarui.');
        } catch (err) {
            showFlash('error', err instanceof ApiError ? err.message : 'Gagal memperbarui profil.');
        } finally {
            setSavingProfile(false);
        }
    };

    const handleExportJson = async () => {
        const [estates, harvests, transactions, priceReferences] = await Promise.all([
            localDb.estates.toArray(),
            localDb.harvests.toArray(),
            localDb.transactions.toArray(),
            localDb.priceReferences.filter((p) => !p.isPublic).toArray(),
        ]);

        const payload = {
            exportedAt: new Date().toISOString(),
            complianceNote: 'Ekspor data subjek sesuai hak akses UU PDP No. 27/2022.',
            user,
            workspace,
            estates,
            harvests,
            transactions,
            personalPriceReferences: priceReferences,
        };

        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sawitkalkulator-data-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleAccountDelete = async (e: FormEvent) => {
        e.preventDefault();
        if (!accessToken) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await apiRequest('/settings/account', {
                method: 'DELETE',
                token: accessToken,
                body: { password: deletePassword },
            });
            await localDb.delete();
            await logout();
            navigate('/');
            window.location.reload();
        } catch (err) {
            setDeleteError(err instanceof ApiError ? err.message : 'Gagal menghapus akun.');
        } finally {
            setDeleting(false);
        }
    };

    return (
        <AppShell>
            <div className="space-y-6 max-w-3xl">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                        Akun, Sinkronisasi & Privasi
                    </h1>
                    <p className="text-sm text-ink-muted mt-1">
                        Kelola sinkronisasi offline-ke-cloud, profil kebun, serta hak data pribadi sesuai UU PDP No. 27/2022.
                    </p>
                </div>

                {/* Sync & Account Card */}
                <section className="rounded-2xl border border-line bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <p className="text-xs font-semibold text-ink-muted">Status Penyimpanan & SaaS</p>
                        <p className="text-lg font-extrabold text-palm">
                            {user ? `Terhubung Cloud (${workspace?.planTier === 'free' ? 'Gratis Petani' : workspace?.planTier})` : 'Mode Lokal Perangkat (Offline-First)'}
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums">
                            {stats.estates} kebun • {stats.harvests} panen • {stats.transactions} entri kas • {pendingCount} menunggu sync
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {user ? (
                            <>
                                <button
                                    type="button"
                                    disabled={!isOnline || syncState === 'syncing'}
                                    onClick={() => void triggerSync()}
                                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-50 cursor-pointer"
                                >
                                    <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                                    Sinkronkan Sekarang
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void logout().then(() => navigate('/'))}
                                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-surface-muted cursor-pointer"
                                >
                                    <LogOut className="h-4 w-4" />
                                    Keluar
                                </button>
                            </>
                        ) : (
                            <>
                                <Link
                                    to="/register"
                                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover"
                                >
                                    <Cloud className="h-4 w-4" />
                                    Aktifkan Backup Cloud Gratis
                                </Link>
                                <Link
                                    to="/login"
                                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-surface-muted"
                                >
                                    <LogIn className="h-4 w-4" />
                                    Masuk
                                </Link>
                            </>
                        )}
                    </div>
                </section>

                {/* Profile Form (Authenticated) */}
                {user && (
                    <form
                        onSubmit={(e) => void handleProfileSave(e)}
                        className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4"
                    >
                        <h2 className="text-base font-bold text-ink">Profil Pemilik & Ruang Kerja Kebun</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Nama Lengkap</label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">No. WhatsApp</label>
                                <input
                                    type="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Nama Buku Kas / Kebun</label>
                                <input
                                    type="text"
                                    required
                                    value={workspaceName}
                                    onChange={(e) => setWorkspaceName(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Provinsi Utama</label>
                                <input
                                    type="text"
                                    value={defaultRegion}
                                    onChange={(e) => setDefaultRegion(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingProfile || !isOnline}
                                className="h-11 rounded-xl bg-palm px-6 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-50 cursor-pointer"
                            >
                                {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                            </button>
                        </div>
                    </form>
                )}

                {/* UU PDP Data Controls */}
                <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-5">
                    <div className="flex items-start gap-3">
                        <ShieldCheck className="h-5 w-5 text-palm mt-0.5 shrink-0" />
                        <div className="space-y-1">
                            <h2 className="text-base font-bold text-ink">Privasi & Hak Subjek Data (UU PDP No. 27/2022)</h2>
                            <p className="text-xs text-ink-muted leading-relaxed">
                                Seluruh data kebun dan buku kas Anda terisolasi penuh. Anda berhak mengunduh salinan lengkap (JSON) kapan saja (termasuk saat offline) atau menghapus akun permanen.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => void handleExportJson()}
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-palm/30 bg-palm-soft px-4 text-sm font-bold text-palm hover:bg-palm hover:text-white transition-colors cursor-pointer"
                        >
                            <Download className="h-4 w-4" />
                            Unduh Semua Data Saya (JSON)
                        </button>

                        {user && (
                            <button
                                type="button"
                                onClick={() => setShowDelete((v) => !v)}
                                className="inline-flex h-11 items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-4 text-sm font-bold text-danger hover:bg-danger hover:text-white transition-colors cursor-pointer"
                            >
                                <Trash2 className="h-4 w-4" />
                                Hapus Akun Permanen
                            </button>
                        )}
                    </div>

                    {showDelete && user && (
                        <form
                            onSubmit={(e) => void handleAccountDelete(e)}
                            className="rounded-xl border border-danger/30 bg-danger-soft/50 p-4 space-y-3"
                        >
                            <p className="text-xs font-bold text-danger">
                                Tindakan ini tidak dapat dibatalkan. Seluruh data cloud & lokal akun Anda akan dihapus permanen.
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2.5">
                                <input
                                    type="password"
                                    required
                                    value={deletePassword}
                                    onChange={(e) => setDeletePassword(e.target.value)}
                                    placeholder="Masukkan kata sandi Anda untuk konfirmasi"
                                    className="flex-1 h-11 rounded-xl border border-danger/30 bg-surface px-3.5 text-sm"
                                />
                                <button
                                    type="submit"
                                    disabled={deleting}
                                    className="h-11 rounded-xl bg-danger px-5 text-sm font-bold text-white hover:opacity-90 cursor-pointer"
                                >
                                    {deleting ? 'Menghapus...' : 'Konfirmasi Hapus'}
                                </button>
                            </div>
                            {deleteError && <p className="text-xs font-semibold text-danger">{deleteError}</p>}
                        </form>
                    )}
                </section>
            </div>
        </AppShell>
    );
}
