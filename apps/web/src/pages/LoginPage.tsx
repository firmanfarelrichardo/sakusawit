import type { AuthSessionDto } from '@sawit/shared';
import { ArrowLeft, LogIn } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PasswordInput } from '@/components/PasswordInput';
import { SakuLogo } from '@/components/SakuLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiRequest } from '@/lib/apiClient';

export default function LoginPage() {
    const { applySession, pendingCount } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        try {
            const session = await apiRequest<AuthSessionDto>('/auth/login', {
                method: 'POST',
                body: { email, password },
            });
            await applySession(session, 'Berhasil masuk. Data lokal & cloud telah disinkronkan.');
            navigate('/calculator');
        } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Gagal masuk. Periksa koneksi internet Anda.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-[100dvh] flex flex-col justify-center px-4 py-10">
            <div className="animate-page-enter w-full max-w-md mx-auto space-y-5">
                <div className="flex items-center justify-between gap-2">
                    <Link
                        to="/calculator"
                        className="btn-glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-ink-muted hover:text-ink"
                    >
                        <ArrowLeft className="h-4 w-4" strokeWidth={1.85} />
                        Kembali ke Kalkulator
                    </Link>
                    <ThemeToggle />
                </div>

                <div className="glass-card-strong rounded-[32px] p-6 sm:p-8 space-y-6">
                    <div className="flex items-center gap-3.5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2FAF5]/95 border border-white/90 shadow-sm shrink-0 p-1.5">
                            <SakuLogo className="h-9 w-9" />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-xl font-extrabold tracking-tight text-ink">Masuk SAKU</h1>
                            <p className="text-xs text-ink-muted">Sawit, Analisis, Kas, Untung · Sinkronisasi cloud</p>
                        </div>
                    </div>

                    {pendingCount > 0 && (
                        <div className="rounded-2xl bg-palm-soft/90 border border-palm/20 px-4 py-3 text-xs font-semibold text-palm">
                            Ada {pendingCount} catatan lokal di perangkat ini yang akan otomatis ter-backup ke cloud setelah masuk.
                        </div>
                    )}

                    {error && (
                        <div className="rounded-2xl bg-danger-soft/90 border border-danger/20 px-4 py-3 text-xs font-semibold text-danger">
                            {error}
                        </div>
                    )}

                    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                        <div className="space-y-1.5">
                            <label htmlFor="email" className="block text-sm font-semibold text-ink">
                                Email
                            </label>
                            <input
                                id="email"
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="nama@email.com"
                                className="glass-input w-full h-12 rounded-2xl px-4 text-sm"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="password" className="block text-sm font-semibold text-ink">
                                Kata Sandi
                            </label>
                            <PasswordInput
                                id="password"
                                required
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="glass-input w-full h-12 rounded-2xl px-4 text-sm"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="btn-primary-pill w-full h-12 inline-flex items-center justify-center gap-2 rounded-full px-5 text-sm font-bold disabled:opacity-60 cursor-pointer"
                        >
                            <LogIn className="h-4 w-4" strokeWidth={2} />
                            {submitting ? 'Memproses...' : 'Masuk & Sinkronkan'}
                        </button>
                    </form>

                    <p className="text-center text-sm text-ink-muted">
                        Belum punya akun?{' '}
                        <Link to="/register" className="font-bold text-palm hover:underline">
                            Daftar Gratis
                        </Link>
                    </p>
                    <p className="text-center text-xs text-ink-muted">
                        <Link to="/privacy-policy" className="hover:text-ink hover:underline">
                            Kebijakan Privasi
                        </Link>
                        {' · '}
                        <Link to="/terms" className="hover:text-ink hover:underline">
                            Ketentuan Layanan
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
