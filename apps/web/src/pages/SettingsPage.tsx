import {
    type AuthUserDto,
    formatIdr,
    getPlanQuota,
    PLAN_QUOTAS,
    type WorkspaceDto,
    type WorkspaceMemberDto,
} from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    Cloud,
    CreditCard,
    Download,
    KeyRound,
    LogIn,
    LogOut,
    Monitor,
    Moon,
    RefreshCw,
    ShieldCheck,
    Sun,
    Trash2,
    UserPlus,
    Users,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GlassSelect } from '@/components/GlassSelect';
import { PasswordInput } from '@/components/PasswordInput';
import { useAuth } from '@/context/AuthContext';
import { type ThemePreference, useTheme } from '@/context/ThemeContext';
import { localDb } from '@/db/localDb';
import { ApiError, apiRequest } from '@/lib/apiClient';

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
    const { preference, setPreference } = useTheme();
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
    const [defaultRegion, setDefaultRegion] = useState(workspace?.defaultRegion ?? '');
    const [savingProfile, setSavingProfile] = useState(false);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [pwError, setPwError] = useState<string | null>(null);
    const [changingPw, setChangingPw] = useState(false);

    const [showDelete, setShowDelete] = useState(false);
    const [deletePassword, setDeletePassword] = useState('');
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const [members, setMembers] = useState<WorkspaceMemberDto[]>([]);
    const [inviteName, setInviteName] = useState('');
    const [inviteEmail, setInviteEmail] = useState('');
    const [invitePassword, setInvitePassword] = useState('');
    const [inviteRole, setInviteRole] = useState<'foreman' | 'manager'>('foreman');
    const [inviting, setInviting] = useState(false);
    const [upgradingPlan, setUpgradingPlan] = useState<string | null>(null);

    const isOwner = !workspace?.role || workspace.role === 'owner';
    const currentQuota = getPlanQuota(workspace?.planTier);

    const handleRequestUpgrade = async (targetPlan: 'pro' | 'ram_business') => {
        if (!accessToken) return;
        setUpgradingPlan(targetPlan);
        try {
            const res = await apiRequest<{ data: { externalEventId: string; amountIdr: number } }>(
                '/billing/checkout',
                {
                    method: 'POST',
                    token: accessToken,
                    body: { targetPlan, provider: 'qris' },
                },
            );
            showFlash(
                'success',
                `Invoice QRIS ${res.data.externalEventId} (${formatIdr(res.data.amountIdr)}) dibuat. Aktivasi otomatis setelah pembayaran terkonfirmasi.`,
            );
        } catch (err) {
            showFlash('error', err instanceof ApiError ? err.message : 'Gagal membuat invoice paket.');
        } finally {
            setUpgradingPlan(null);
        }
    };

    const loadMembers = async (token: string) => {
        try {
            const res = await apiRequest<{ data: WorkspaceMemberDto[] }>('/members', { token });
            setMembers(res.data);
        } catch {
            // Non-owner or offline
        }
    };

    useEffect(() => {
        if (accessToken && isOnline && isOwner) {
            void loadMembers(accessToken);
        }
    }, [accessToken, isOnline, isOwner]);

    const handleInviteMember = async (e: FormEvent) => {
        e.preventDefault();
        if (!accessToken) return;
        setInviting(true);
        try {
            await apiRequest('/members', {
                method: 'POST',
                token: accessToken,
                body: {
                    email: inviteEmail,
                    name: inviteName || undefined,
                    password: invitePassword || undefined,
                    role: inviteRole,
                },
            });
            setInviteName('');
            setInviteEmail('');
            setInvitePassword('');
            showFlash('success', 'Anggota tim berhasil ditambahkan ke workspace.');
            await loadMembers(accessToken);
        } catch (err) {
            showFlash('error', err instanceof ApiError ? err.message : 'Gagal mengundang anggota.');
        } finally {
            setInviting(false);
        }
    };

    const handleRemoveMember = async (memberId: number) => {
        if (!accessToken) return;
        try {
            await apiRequest(`/members/${memberId}`, { method: 'DELETE', token: accessToken });
            showFlash('success', 'Anggota tim dihapus dari workspace.');
            await loadMembers(accessToken);
        } catch (err) {
            showFlash('error', err instanceof ApiError ? err.message : 'Gagal menghapus anggota.');
        }
    };

    useEffect(() => {
        if (user) {
            setName(user.name);
            setPhone(user.phone ?? '');
        }
        if (workspace) {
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
                body: {
                    name,
                    phone: phone || null,
                    ...(isOwner ? { defaultRegion: defaultRegion || null } : {}),
                },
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
        a.download = `saku-data-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleChangePassword = async (e: FormEvent) => {
        e.preventDefault();
        if (!accessToken) return;
        setPwError(null);
        if (newPassword !== confirmPassword) {
            setPwError('Konfirmasi kata sandi baru tidak sama.');
            return;
        }
        setChangingPw(true);
        try {
            await apiRequest('/settings/password', {
                method: 'PUT',
                token: accessToken,
                body: { currentPassword, newPassword },
            });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            showFlash('success', 'Kata sandi berhasil diganti.');
        } catch (err) {
            setPwError(err instanceof ApiError ? err.message : 'Gagal mengganti kata sandi.');
        } finally {
            setChangingPw(false);
        }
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
        <div className="space-y-6 max-w-4xl">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                        Akun, Sinkronisasi & Privasi
                    </h1>
                    <p className="text-sm text-ink-muted mt-1">
                        Kelola sinkronisasi offline-ke-cloud, profil kebun, serta hak data pribadi sesuai UU PDP No. 27/2022.
                    </p>
                </div>

                {/* Sync & Account Card */}
                <section className="animate-card-in stagger-1 glass-card rounded-[28px] p-5 sm:p-6 bg-gradient-to-br from-palm-soft/65 via-white/65 to-lime-soft/55 dark:from-white/[0.05] dark:via-transparent dark:to-white/[0.02] flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            Status Penyimpanan
                        </p>
                        <p className="text-lg sm:text-xl font-extrabold text-palm">
                            {user
                                ? `Terhubung Cloud (${workspace?.planTier === 'free' ? 'Gratis Petani' : workspace?.planTier})`
                                : 'Mode Lokal Perangkat'}
                        </p>
                        <p className="text-xs text-ink-muted font-num">
                            {stats.estates} kebun · {stats.harvests} panen · {stats.transactions} entri kas · {pendingCount}{' '}
                            menunggu sync
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {user ? (
                            <>
                                <button
                                    type="button"
                                    disabled={!isOnline || syncState === 'syncing'}
                                    onClick={() => void triggerSync()}
                                    className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold disabled:opacity-50 cursor-pointer"
                                >
                                    <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                                    Sinkronkan Sekarang
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void logout().then(() => navigate('/'))}
                                    className="btn-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold cursor-pointer"
                                >
                                    <LogOut className="h-4 w-4" strokeWidth={1.85} />
                                    Keluar
                                </button>
                            </>
                        ) : (
                            <>
                                <Link
                                    to="/register"
                                    className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold"
                                >
                                    <Cloud className="h-4 w-4" strokeWidth={1.85} />
                                    Aktifkan Backup Cloud Gratis
                                </Link>
                                <Link
                                    to="/login"
                                    className="btn-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold"
                                >
                                    <LogIn className="h-4 w-4" strokeWidth={1.85} />
                                    Masuk
                                </Link>
                            </>
                        )}
                    </div>
                </section>

                {/* Theme Appearance Selector */}
                <section className="animate-card-in stagger-2 glass-card rounded-[28px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                        <h2 className="text-base font-bold text-ink">Tampilan Tema</h2>
                        <p className="text-xs text-ink-muted">
                            Pilih mode terang, mode gelap, atau sesuaikan otomatis dengan pengaturan perangkat.
                        </p>
                    </div>
                    <div className="glass-inset inline-flex rounded-full p-1 gap-1">
                        {(
                            [
                                { value: 'light', label: 'Terang', icon: Sun },
                                { value: 'dark', label: 'Gelap', icon: Moon },
                                { value: 'system', label: 'Sistem', icon: Monitor },
                            ] as { value: ThemePreference; label: string; icon: typeof Sun }[]
                        ).map((opt) => {
                            const Icon = opt.icon;
                            const active = preference === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setPreference(opt.value)}
                                    className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-all cursor-pointer ${
                                        active
                                            ? 'btn-ink-pill'
                                            : 'text-ink-muted hover:text-ink hover:bg-white/50 dark:hover:bg-white/10'
                                    }`}
                                >
                                    <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                                    <span>{opt.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* Profile Form (Authenticated) */}
                {user && (
                    <form
                        onSubmit={(e) => void handleProfileSave(e)}
                        className="animate-card-in stagger-2 glass-card rounded-[28px] p-5 sm:p-6 space-y-4"
                    >
                        <h2 className="text-base font-bold text-ink">
                            {isOwner ? 'Profil Pemilik' : 'Profil Akun'}
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Nama Lengkap</label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">No. WhatsApp</label>
                                <input
                                    type="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-num"
                                />
                            </div>
                            {isOwner && (
                                <div className="space-y-1.5">
                                    <label className="block text-xs font-semibold text-ink-muted">Provinsi Utama</label>
                                    <input
                                        type="text"
                                        value={defaultRegion}
                                        onChange={(e) => setDefaultRegion(e.target.value)}
                                        className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                                    />
                                </div>
                            )}
                        </div>
                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingProfile || !isOnline}
                                className="btn-primary-pill h-11 rounded-full px-6 text-sm font-bold disabled:opacity-50 cursor-pointer"
                            >
                                {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                            </button>
                        </div>
                    </form>
                )}

                {/* Keamanan Akun: ganti kata sandi & hapus akun */}
                {user && (
                    <section className="animate-card-in stagger-3 glass-card rounded-[28px] p-5 sm:p-6 space-y-5">
                        <div className="flex items-center gap-3">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-palm-soft text-palm shrink-0">
                                <KeyRound className="h-5 w-5" strokeWidth={1.85} />
                            </span>
                            <h2 className="text-base font-bold text-ink">Keamanan Akun</h2>
                        </div>

                        <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <PasswordInput
                                    required
                                    autoComplete="current-password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    placeholder="Kata sandi lama"
                                    className="glass-input w-full min-w-0 h-11 rounded-2xl px-3.5 text-sm"
                                />
                                <PasswordInput
                                    required
                                    minLength={8}
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Kata sandi baru (min. 8)"
                                    className="glass-input w-full min-w-0 h-11 rounded-2xl px-3.5 text-sm"
                                />
                                <PasswordInput
                                    required
                                    minLength={8}
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Ulangi kata sandi baru"
                                    className="glass-input w-full min-w-0 h-11 rounded-2xl px-3.5 text-sm"
                                />
                            </div>
                            {pwError && <p className="text-xs font-semibold text-danger">{pwError}</p>}
                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={changingPw || !isOnline}
                                    className="btn-primary-pill h-11 rounded-full px-6 text-sm font-bold disabled:opacity-50 cursor-pointer"
                                >
                                    {changingPw ? 'Menyimpan...' : 'Ganti Kata Sandi'}
                                </button>
                            </div>
                        </form>

                        {isOwner && (
                            <div className="space-y-3 pt-4 border-t border-line">
                                <button
                                    type="button"
                                    onClick={() => setShowDelete((v) => !v)}
                                    className="inline-flex h-11 items-center gap-2 rounded-full bg-danger-soft px-5 text-sm font-bold text-danger hover:bg-danger hover:text-white transition-colors cursor-pointer"
                                >
                                    <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                                    Hapus Akun Permanen
                                </button>

                                {showDelete && (
                                    <form
                                        onSubmit={(e) => void handleAccountDelete(e)}
                                        className="animate-pop-in rounded-3xl border border-danger/25 bg-danger-soft/65 p-4 space-y-3"
                                    >
                                        <p className="text-xs font-bold text-danger">
                                            Tindakan ini tidak dapat dibatalkan. Seluruh data cloud & lokal akun Anda akan dihapus permanen.
                                        </p>
                                        <div className="flex flex-col sm:flex-row gap-2.5">
                                            <PasswordInput
                                                required
                                                autoComplete="current-password"
                                                value={deletePassword}
                                                onChange={(e) => setDeletePassword(e.target.value)}
                                                placeholder="Masukkan kata sandi Anda untuk konfirmasi"
                                                wrapperClassName="flex-1 min-w-0"
                                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                                            />
                                            <button
                                                type="submit"
                                                disabled={deleting}
                                                className="h-11 rounded-full bg-danger px-5 text-sm font-bold text-white hover:opacity-90 cursor-pointer"
                                            >
                                                {deleting ? 'Menghapus...' : 'Konfirmasi Hapus'}
                                            </button>
                                        </div>
                                        {deleteError && <p className="text-xs font-semibold text-danger">{deleteError}</p>}
                                    </form>
                                )}
                            </div>
                        )}
                    </section>
                )}

                {/* Team & Multi-Role Foreman Management (Owner only) */}
                {user && isOwner && (
                    <section className="animate-card-in stagger-3 glass-card rounded-[28px] p-5 sm:p-6 space-y-5">
                        <div className="flex items-start gap-3">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-sky-soft text-sky-ink shrink-0">
                                <Users className="h-5 w-5" strokeWidth={1.85} />
                            </span>
                            <div className="space-y-1 min-w-0">
                                <h2 className="text-base font-bold text-ink">Tim Kebun & Peran (Pemilik / Manajer / Mandor)</h2>
                                <p className="text-xs text-ink-muted leading-relaxed">
                                    Tambahkan Mandor untuk mencatat panen dan pengeluaran lapangan tanpa dapat melihat laporan laba/rugi atau menghapus kebun.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={(e) => void handleInviteMember(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                                type="email"
                                required
                                value={inviteEmail}
                                onChange={(e) => setInviteEmail(e.target.value)}
                                placeholder="Email anggota / mandor"
                                className="glass-input h-11 rounded-2xl px-3.5 text-sm"
                            />
                            <GlassSelect<'foreman' | 'manager'>
                                value={inviteRole}
                                onChange={setInviteRole}
                                options={[
                                    {
                                        value: 'foreman',
                                        label: 'Mandor',
                                        description: 'Input panen & pengeluaran lapangan',
                                    },
                                    {
                                        value: 'manager',
                                        label: 'Manajer',
                                        description: 'Kelola kebun & lihat laporan laba/rugi',
                                    },
                                ]}
                            />
                            <input
                                type="text"
                                value={inviteName}
                                onChange={(e) => setInviteName(e.target.value)}
                                placeholder="Nama (wajib jika akun baru)"
                                className="glass-input h-11 rounded-2xl px-3.5 text-sm"
                            />
                            <PasswordInput
                                minLength={8}
                                autoComplete="new-password"
                                value={invitePassword}
                                onChange={(e) => setInvitePassword(e.target.value)}
                                placeholder="Kata sandi awal (akun baru)"
                                className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                            />
                            <div className="sm:col-span-2 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={inviting || !isOnline}
                                    className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold disabled:opacity-50 cursor-pointer"
                                >
                                    <UserPlus className="h-4 w-4" strokeWidth={1.85} />
                                    {inviting ? 'Menambahkan...' : 'Undang Anggota'}
                                </button>
                            </div>
                        </form>

                        {members.length > 0 && (
                            <div className="divide-y divide-line border-t border-line pt-2">
                                {members.map((m) => (
                                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                                        <div className="min-w-0">
                                            <p className="font-bold text-ink truncate">{m.name}</p>
                                            <p className="text-xs text-ink-muted truncate">{m.email}</p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="glass-chip rounded-full px-3 py-1 text-xs font-bold text-ink">
                                                {m.role === 'owner' ? 'Pemilik' : m.role === 'manager' ? 'Manajer' : 'Mandor'}
                                            </span>
                                            {m.role !== 'owner' && (
                                                <button
                                                    type="button"
                                                    onClick={() => void handleRemoveMember(m.id)}
                                                    className="inline-flex h-9 items-center rounded-full bg-danger-soft px-3 text-xs font-bold text-danger hover:bg-danger hover:text-white transition-colors cursor-pointer"
                                                >
                                                    Hapus
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* SaaS Plan & Billing Card */}
                {user && isOwner && (
                    <section className="animate-card-in stagger-4 glass-card rounded-[28px] p-5 sm:p-6 space-y-4">
                        <div className="flex items-start gap-3">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-lime-accent text-[#13241b] shrink-0">
                                <CreditCard className="h-5 w-5" strokeWidth={1.85} />
                            </span>
                            <div className="space-y-1 min-w-0">
                                <h2 className="text-base font-bold text-ink">
                                    Paket Aktif: {currentQuota.label}
                                </h2>
                                <p className="text-xs text-ink-muted leading-relaxed">
                                    Kuota saat ini: hingga {currentQuota.maxEstates} kebun dan {currentQuota.maxMembers} anggota tim. Pembayaran QRIS / Midtrans / Xendit terverifikasi otomatis.
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {Object.values(PLAN_QUOTAS).map((plan) => {
                                const isCurrent = plan.tier === currentQuota.tier;
                                return (
                                    <div
                                        key={plan.tier}
                                        className={`rounded-3xl p-4 flex flex-col justify-between gap-3 ${
                                            isCurrent
                                                ? 'bg-gradient-to-br from-palm-soft/85 via-white/75 to-lime-soft/75 dark:from-white/[0.06] dark:via-transparent dark:to-white/[0.02] border border-palm/30 shadow-xs'
                                                : 'glass-inset'
                                        }`}
                                    >
                                        <div className="space-y-1">
                                            <p className="text-sm font-bold text-ink">{plan.label}</p>
                                            <p className="text-base font-extrabold text-palm font-num">
                                                {plan.priceMonthlyIdr === 0
                                                    ? 'Gratis'
                                                    : `${formatIdr(plan.priceMonthlyIdr)}/bln`}
                                            </p>
                                            <p className="text-xs text-ink-muted">
                                                Maks. {plan.maxEstates} kebun · {plan.maxMembers} anggota
                                            </p>
                                        </div>
                                        {isCurrent ? (
                                            <span className="btn-ink-pill inline-flex h-10 items-center justify-center rounded-full px-3 text-xs font-bold">
                                                Paket Aktif
                                            </span>
                                        ) : plan.tier !== 'free' ? (
                                            <button
                                                type="button"
                                                disabled={!isOnline || upgradingPlan === plan.tier}
                                                onClick={() =>
                                                    void handleRequestUpgrade(plan.tier as 'pro' | 'ram_business')
                                                }
                                                className="btn-primary-pill h-10 rounded-full px-4 text-xs font-bold disabled:opacity-50 cursor-pointer"
                                            >
                                                {upgradingPlan === plan.tier ? 'Membuat Invoice...' : 'Upgrade (QRIS)'}
                                            </button>
                                        ) : null}
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* UU PDP Data Controls */}
                <section className="animate-card-in stagger-5 glass-card rounded-[28px] p-5 sm:p-6 space-y-5">
                    <div className="flex items-start gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-palm-soft text-palm shrink-0">
                            <ShieldCheck className="h-5 w-5" strokeWidth={1.85} />
                        </span>
                        <div className="space-y-1 min-w-0">
                            <h2 className="text-base font-bold text-ink">Privasi & Hak Subjek Data (UU PDP No. 27/2022)</h2>
                            <p className="text-xs text-ink-muted leading-relaxed">
                                Seluruh data kebun dan buku kas Anda terisolasi penuh. Anda berhak mengunduh salinan lengkap (JSON) kapan saja (termasuk saat offline).
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => void handleExportJson()}
                            className="btn-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold text-palm cursor-pointer"
                        >
                            <Download className="h-4 w-4" strokeWidth={1.85} />
                            Unduh Semua Data Saya (JSON)
                        </button>

                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-line text-xs text-ink-muted lg:hidden">
                        <Link to="/privacy-policy" className="font-semibold text-palm hover:underline">
                            Kebijakan Privasi
                        </Link>
                        <span>·</span>
                        <Link to="/terms" className="font-semibold text-palm hover:underline">
                            Ketentuan Layanan
                        </Link>
                    </div>
                </section>
            </div>
    );
}
