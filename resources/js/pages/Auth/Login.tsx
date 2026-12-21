import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, LogIn, Sprout } from 'lucide-react';
import type { FormEvent } from 'react';
import { loadPendingDraft } from '@/lib/storage';

export default function Login() {
    const hasPendingDraft = typeof window !== 'undefined' && loadPendingDraft() !== null;
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: true,
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        post('/login');
    };

    return (
        <div className="min-h-[100dvh] bg-canvas flex flex-col justify-center px-4 py-10">
            <Head title="Masuk Akun" />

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
                            <h1 className="text-xl font-extrabold text-ink">Masuk SawitKalkulator</h1>
                            <p className="text-xs text-ink-muted">Akses Buku Kas & riwayat kebun sawit Anda</p>
                        </div>
                    </div>

                    {hasPendingDraft && (
                        <div className="rounded-xl border border-palm/25 bg-palm-soft px-3.5 py-2.5 text-xs font-medium text-palm">
                            Hitungan panen Anda tersimpan sementara dan akan otomatis muncul setelah masuk.
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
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

                        <div className="space-y-1.5">
                            <label htmlFor="password" className="block text-sm font-semibold text-ink">
                                Kata Sandi
                            </label>
                            <input
                                id="password"
                                type="password"
                                required
                                autoComplete="current-password"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm text-ink focus:border-palm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-palm/20"
                            />
                            {errors.password && <p className="text-xs font-medium text-danger">{errors.password}</p>}
                        </div>

                        <label className="flex items-center gap-2.5 text-sm text-ink-muted cursor-pointer">
                            <input
                                type="checkbox"
                                checked={data.remember}
                                onChange={(e) => setData('remember', e.target.checked)}
                                className="h-4 w-4 rounded border-line text-palm focus:ring-palm"
                            />
                            Tetap masuk di perangkat ini
                        </label>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            <LogIn className="h-4 w-4" />
                            {processing ? 'Memproses...' : 'Masuk'}
                        </button>
                    </form>

                    <p className="text-center text-sm text-ink-muted">
                        Belum punya akun?{' '}
                        <Link href="/register" className="font-bold text-palm hover:underline">
                            Daftar Gratis
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
