import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Sprout, UserPlus } from 'lucide-react';
import type { FormEvent } from 'react';
import { loadPendingDraft } from '@/lib/storage';

const PROVINCES = [
    'Riau',
    'Sumatera Utara',
    'Sumatera Selatan',
    'Jambi',
    'Bengkulu',
    'Lampung',
    'Aceh',
    'Sumatera Barat',
    'Kalimantan Tengah',
    'Kalimantan Barat',
    'Kalimantan Timur',
    'Kalimantan Selatan',
    'Sulawesi Barat',
    'Papua / Lainnya',
];

export default function Register() {
    const hasPendingDraft = typeof window !== 'undefined' && loadPendingDraft() !== null;
    const { data, setData, post, processing, errors } = useForm({
        name: '',
        email: '',
        phone: '',
        region: 'Riau',
        password: '',
        password_confirmation: '',
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        post('/register');
    };

    return (
        <div className="min-h-[100dvh] bg-canvas flex flex-col justify-center px-4 py-10">
            <Head title="Daftar Akun Gratis" />

            <div className="w-full max-w-md mx-auto space-y-6">
                <Link
                    href="/"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Kembali ke Kalkulator
                </Link>

                <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-palm text-white shrink-0">
                            <Sprout className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-extrabold text-ink">Buat Buku Kas Gratis</h1>
                            <p className="text-xs text-ink-muted">Khusus petani & pengelola kebun kelapa sawit</p>
                        </div>
                    </div>

                    {hasPendingDraft && (
                        <div className="rounded-xl border border-palm/25 bg-palm-soft px-3.5 py-2.5 text-xs font-medium text-palm">
                            Hitungan panen Anda sudah diamankan. Setelah daftar, Anda bisa langsung menyimpannya ke Buku Kas.
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-1.5">
                            <label htmlFor="name" className="block text-sm font-semibold text-ink">
                                Nama Lengkap
                            </label>
                            <input
                                id="name"
                                type="text"
                                required
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                placeholder="Contoh: Pak Budi Santoso"
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                            />
                            {errors.name && <p className="text-xs font-medium text-danger">{errors.name}</p>}
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="email" className="block text-sm font-semibold text-ink">
                                Email
                            </label>
                            <input
                                id="email"
                                type="email"
                                required
                                autoComplete="email"
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                placeholder="nama@email.com"
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                            />
                            {errors.email && <p className="text-xs font-medium text-danger">{errors.email}</p>}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label htmlFor="phone" className="block text-sm font-semibold text-ink">
                                    No. WhatsApp (Opsional)
                                </label>
                                <input
                                    id="phone"
                                    type="tel"
                                    value={data.phone}
                                    onChange={(e) => setData('phone', e.target.value)}
                                    placeholder="0812..."
                                    className="w-full h-12 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:border-palm focus:bg-surface focus:outline-none"
                                />
                                {errors.phone && <p className="text-xs font-medium text-danger">{errors.phone}</p>}
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="region" className="block text-sm font-semibold text-ink">
                                    Provinsi Kebun
                                </label>
                                <select
                                    id="region"
                                    value={data.region}
                                    onChange={(e) => setData('region', e.target.value)}
                                    className="w-full h-12 rounded-xl border border-line bg-canvas px-3 text-sm font-medium text-ink focus:border-palm focus:bg-surface focus:outline-none"
                                >
                                    {PROVINCES.map((prov) => (
                                        <option key={prov} value={prov}>
                                            {prov}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="password" className="block text-sm font-semibold text-ink">
                                Kata Sandi (minimal 8 karakter)
                            </label>
                            <input
                                id="password"
                                type="password"
                                required
                                autoComplete="new-password"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                            />
                            {errors.password && <p className="text-xs font-medium text-danger">{errors.password}</p>}
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="password_confirmation" className="block text-sm font-semibold text-ink">
                                Ulangi Kata Sandi
                            </label>
                            <input
                                id="password_confirmation"
                                type="password"
                                required
                                autoComplete="new-password"
                                value={data.password_confirmation}
                                onChange={(e) => setData('password_confirmation', e.target.value)}
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            <UserPlus className="h-4 w-4" />
                            {processing ? 'Membuat Akun...' : 'Daftar & Mulai Mencatat'}
                        </button>
                    </form>

                    <p className="text-center text-sm text-ink-muted">
                        Sudah punya akun?{' '}
                        <Link href="/login" className="font-bold text-palm hover:underline">
                            Masuk di sini
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
