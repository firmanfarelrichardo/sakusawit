import type { AuthSessionDto } from '@sawit/shared';
import { ArrowLeft, Sprout, UserPlus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiRequest } from '@/lib/apiClient';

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

export default function RegisterPage() {
    const { applySession, pendingCount } = useAuth();
    const navigate = useNavigate();

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [region, setRegion] = useState('Riau');
    const [password, setPassword] = useState('');
    const [passwordConfirm, setPasswordConfirm] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (password !== passwordConfirm) {
            setError('Konfirmasi kata sandi tidak cocok.');
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            const session = await apiRequest<AuthSessionDto>('/auth/register', {
                method: 'POST',
                body: { name, email, phone: phone || null, region, password },
            });
            await applySession(session, 'Akun dibuat & seluruh catatan lokal Anda telah disinkronkan ke cloud.');
            navigate('/');
        } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Gagal mendaftar. Periksa koneksi internet Anda.');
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
                            <h1 className="text-xl font-extrabold text-ink">Daftar Backup Cloud Gratis</h1>
                            <p className="text-xs text-ink-muted">Aman antar HP & tetap 100% jalan offline di kebun</p>
                        </div>
                    </div>

                    {pendingCount > 0 && (
                        <div className="rounded-xl border border-palm/25 bg-palm-soft px-3.5 py-2.5 text-xs font-medium text-palm">
                            {pendingCount} catatan lokal Anda di perangkat ini akan otomatis dibackup ke akun baru Anda.
                        </div>
                    )}

                    {error && (
                        <div className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-semibold text-danger">
                            {error}
                        </div>
                    )}

                    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                        <div className="space-y-1.5">
                            <label htmlFor="name" className="block text-sm font-semibold text-ink">
                                Nama Lengkap
                            </label>
                            <input
                                id="name"
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Pak Budi Santoso"
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="email" className="block text-sm font-semibold text-ink">
                                Email
                            </label>
                            <input
                                id="email"
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="nama@email.com"
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label htmlFor="phone" className="block text-sm font-semibold text-ink">
                                    No. WA (Opsional)
                                </label>
                                <input
                                    id="phone"
                                    type="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="0812..."
                                    className="w-full h-12 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label htmlFor="region" className="block text-sm font-semibold text-ink">
                                    Provinsi
                                </label>
                                <select
                                    id="region"
                                    value={region}
                                    onChange={(e) => setRegion(e.target.value)}
                                    className="w-full h-12 rounded-xl border border-line bg-canvas px-3 text-sm"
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
                                minLength={8}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="password_confirmation" className="block text-sm font-semibold text-ink">
                                Ulangi Kata Sandi
                            </label>
                            <input
                                id="password_confirmation"
                                type="password"
                                required
                                minLength={8}
                                value={passwordConfirm}
                                onChange={(e) => setPasswordConfirm(e.target.value)}
                                className="w-full h-12 rounded-xl border border-line bg-canvas px-4 text-sm"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 cursor-pointer"
                        >
                            <UserPlus className="h-4 w-4" />
                            {submitting ? 'Membuat Akun...' : 'Daftar & Backup Sekarang'}
                        </button>
                    </form>

                    <p className="text-center text-sm text-ink-muted">
                        Sudah punya akun?{' '}
                        <Link to="/login" className="font-bold text-palm hover:underline">
                            Masuk di sini
                        </Link>
                    </p>
                    <p className="text-center text-xs text-ink-muted">
                        Dengan mendaftar, Anda menyetujui{' '}
                        <Link to="/privacy-policy" className="font-semibold text-palm hover:underline">Kebijakan Privasi</Link>
                        {' & '}
                        <Link to="/terms" className="font-semibold text-palm hover:underline">Ketentuan Layanan</Link>.
                    </p>
                </div>
            </div>
        </div>
    );
}
