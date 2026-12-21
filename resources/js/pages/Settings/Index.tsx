import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Download, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import AppShell from '@/layouts/AppShell';
import type { SharedPageProps } from '@/types/sawit';

interface SettingsPageProps {
    stats: {
        estates_count: number;
        harvests_count: number;
        transactions_count: number;
    };
}

export default function SettingsIndex({ stats }: SettingsPageProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    const profileForm = useForm({
        name: auth.user?.name ?? '',
        phone: auth.user?.phone ?? '',
        workspace_name: auth.workspace?.name ?? '',
        default_region: auth.workspace?.default_region ?? '',
    });

    const deleteForm = useForm({
        password: '',
    });

    const handleProfileSave = (e: FormEvent) => {
        e.preventDefault();
        profileForm.put('/settings/profile', { preserveScroll: true });
    };

    const handleAccountDelete = (e: FormEvent) => {
        e.preventDefault();
        deleteForm.delete('/settings/account');
    };

    return (
        <AppShell>
            <Head title="Akun & Privasi (UU PDP)" />

            <div className="space-y-6 max-w-3xl">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                        Akun & Privasi Data
                    </h1>
                    <p className="text-sm text-ink-muted mt-1">
                        Kelola profil kebun Anda, status layanan SaaS, serta kendali data pribadi sesuai UU PDP No. 27/2022.
                    </p>
                </div>

                {/* SaaS Tier & Usage */}
                <section className="rounded-2xl border border-line bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold text-ink-muted">Paket Layanan SaaS Aktif</p>
                        <p className="mt-1 text-lg font-extrabold text-palm uppercase">
                            {auth.workspace?.plan_tier === 'free' ? 'Gratis Petani (Free Tier)' : auth.workspace?.plan_tier}
                        </p>
                        <p className="text-xs text-ink-muted mt-1 tabular-nums">
                            {stats.estates_count} kebun • {stats.harvests_count} panen tercatat • {stats.transactions_count} entri kas
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => router.post('/logout')}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-surface-muted cursor-pointer"
                    >
                        <LogOut className="h-4 w-4" />
                        Keluar Sesi
                    </button>
                </section>

                {/* Profile Form */}
                <form
                    onSubmit={handleProfileSave}
                    className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4"
                >
                    <h2 className="text-base font-bold text-ink">Profil Pemilik & Ruang Kerja Kebun</h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label htmlFor="s_name" className="block text-xs font-semibold text-ink-muted">
                                Nama Lengkap
                            </label>
                            <input
                                id="s_name"
                                type="text"
                                required
                                value={profileForm.data.name}
                                onChange={(e) => profileForm.setData('name', e.target.value)}
                                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink"
                            />
                            {profileForm.errors.name && (
                                <p className="text-xs text-danger">{profileForm.errors.name}</p>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="s_phone" className="block text-xs font-semibold text-ink-muted">
                                No. WhatsApp
                            </label>
                            <input
                                id="s_phone"
                                type="tel"
                                value={profileForm.data.phone}
                                onChange={(e) => profileForm.setData('phone', e.target.value)}
                                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink"
                            />
                            {profileForm.errors.phone && (
                                <p className="text-xs text-danger">{profileForm.errors.phone}</p>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="s_ws" className="block text-xs font-semibold text-ink-muted">
                                Nama Buku Kas / Usaha Kebun
                            </label>
                            <input
                                id="s_ws"
                                type="text"
                                required
                                value={profileForm.data.workspace_name}
                                onChange={(e) => profileForm.setData('workspace_name', e.target.value)}
                                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="s_region" className="block text-xs font-semibold text-ink-muted">
                                Provinsi / Daerah Utama
                            </label>
                            <input
                                id="s_region"
                                type="text"
                                value={profileForm.data.default_region}
                                onChange={(e) => profileForm.setData('default_region', e.target.value)}
                                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={profileForm.processing}
                            className="h-11 rounded-xl bg-palm px-6 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 cursor-pointer"
                        >
                            {profileForm.processing ? 'Menyimpan...' : 'Simpan Profil'}
                        </button>
                    </div>
                </form>

                {/* UU PDP Data Portability & Erasure */}
                <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-5">
                    <div className="flex items-start gap-3">
                        <ShieldCheck className="h-5 w-5 text-palm mt-0.5 shrink-0" />
                        <div className="space-y-1">
                            <h2 className="text-base font-bold text-ink">
                                Privasi & Hak Subjek Data (UU PDP No. 27/2022)
                            </h2>
                            <p className="text-xs text-ink-muted leading-relaxed">
                                Seluruh data panen, harga, dan keuangan kebun Anda terisolasi penuh untuk akun Anda saja. Anda berhak mengunduh salinan lengkap atau menghapus seluruh data secara permanen kapan saja.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <a
                            href="/settings/export-data"
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-palm/30 bg-palm-soft px-4 text-sm font-bold text-palm hover:bg-palm hover:text-white transition-colors"
                        >
                            <Download className="h-4 w-4" />
                            Unduh Semua Data Saya (JSON)
                        </a>

                        <button
                            type="button"
                            onClick={() => setShowDeleteConfirm((v) => !v)}
                            className="inline-flex h-11 items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-4 text-sm font-bold text-danger hover:bg-danger hover:text-white transition-colors cursor-pointer"
                        >
                            <Trash2 className="h-4 w-4" />
                            Hapus Akun Permanen
                        </button>
                    </div>

                    {showDeleteConfirm && (
                        <form
                            onSubmit={handleAccountDelete}
                            className="rounded-xl border border-danger/30 bg-danger-soft/50 p-4 space-y-3"
                        >
                            <p className="text-xs font-bold text-danger">
                                Tindakan ini tidak dapat dibatalkan. Seluruh data kebun, catatan panen, dan buku kas Anda akan dihapus permanen.
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2.5">
                                <input
                                    type="password"
                                    required
                                    value={deleteForm.data.password}
                                    onChange={(e) => deleteForm.setData('password', e.target.value)}
                                    placeholder="Masukkan kata sandi Anda untuk konfirmasi"
                                    className="flex-1 h-11 rounded-xl border border-danger/30 bg-surface px-3.5 text-sm"
                                />
                                <button
                                    type="submit"
                                    disabled={deleteForm.processing}
                                    className="h-11 rounded-xl bg-danger px-5 text-sm font-bold text-white hover:opacity-90 cursor-pointer"
                                >
                                    Konfirmasi Hapus Permanen
                                </button>
                            </div>
                            {deleteForm.errors.password && (
                                <p className="text-xs font-semibold text-danger">{deleteForm.errors.password}</p>
                            )}
                        </form>
                    )}
                </section>
            </div>
        </AppShell>
    );
}
