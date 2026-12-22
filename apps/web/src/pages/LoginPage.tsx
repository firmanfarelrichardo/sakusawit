import type { AuthSessionDto } from '@sawit/shared';
import { ArrowLeft, LogIn, Sprout } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
            navigate('/');
        } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Gagal masuk. Periksa koneksi internet Anda.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-[100dvh] bg-canvas flex flex-col justify-center px-4 py-10">
            <div className="w-full max-w-md mx-auto space-y-6">
                <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink">
                    <ArrowLeft className="h-4 w-4" />
                    Kembali ke Kalkulator
                </Link>

                <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-palm text-white shrink-0">
                            <Sprout className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-extrabold text-ink">Masuk SAKU</h1>
                            <p className="text-xs text-ink-muted">Sinkronkan Buku Kas & kebun sawit antar perangkat</p>
                        </div>
                    </div>

                    {pendingCount > 0 && (
                        <div className="rounded-xl border border-palm/25 bg-palm-soft px-3.5 py-2.5 text-xs font-medium text-palm">
                            Ada {pendingCount} catatan lokal di perangkat ini yang akan otomatis ter-backup ke cloud setelah masuk.
                        </div>
                    )}

                    {error && (
                        <div className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-semibold text-danger">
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
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm"
                            />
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
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 cursor-pointer"
                        >
                            <LogIn className="h-4 w-4" />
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
                        <Link to="/privacy-policy" className="hover:underline">Kebijakan Privasi</Link>
                        {' · '}
                        <Link to="/terms" className="hover:underline">Ketentuan Layanan</Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
