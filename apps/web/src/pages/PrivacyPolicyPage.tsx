import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SakuLogo } from '@/components/SakuLogo';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function PrivacyPolicyPage() {
    return (
        <div className="min-h-[100dvh] text-ink px-4 py-8 sm:py-12">
            <div className="animate-page-enter w-full max-w-3xl mx-auto space-y-5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link
                        to="/"
                        className="glass-pill inline-flex h-10 items-center gap-2 rounded-full pl-1.5 pr-4 text-sm font-bold text-ink hover:bg-white/80 dark:hover:bg-white/10"
                    >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2FAF5]/95 border border-white/90 shadow-sm shrink-0 p-1">
                            <SakuLogo className="h-6 w-6" />
                        </span>
                        <span className="font-display font-extrabold tracking-tight">SAKU</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <ThemeToggle />
                        <Link
                            to="/"
                            className="btn-glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-ink-muted hover:text-ink"
                        >
                            <ArrowLeft className="h-4 w-4" strokeWidth={1.85} />
                            Kembali
                        </Link>
                    </div>
                </div>

                <article className="glass-card-strong rounded-[32px] p-6 sm:p-8 space-y-6">
                    <header className="flex items-start gap-3.5 border-b border-line pb-5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-palm-soft text-palm shrink-0">
                            <ShieldCheck className="h-6 w-6" strokeWidth={1.85} />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
                                Kebijakan Privasi SAKU
                            </h1>
                            <p className="text-xs sm:text-sm text-ink-muted mt-1">
                                Selaras dengan UU Pelindungan Data Pribadi (UU PDP No. 27 Tahun 2022) · Pembaruan terakhir: 22 Desember 2026
                            </p>
                        </div>
                    </header>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">1. Prinsip Minimisasi & Kendali Data</h2>
                        <p>
                            SAKU (Sawit, Analisis, Kas, Untung) dirancang dengan pendekatan <strong className="text-ink">Offline-First</strong>. Tanpa masuk akun,
                            seluruh perhitungan TBS, catatan kebun, dan buku kas Anda disimpan hanya di perangkat Anda
                            sendiri (IndexedDB lokal) dan tidak dikirim ke server mana pun.
                        </p>
                    </section>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">2. Data Pribadi yang Dikumpulkan Saat Backup Cloud</h2>
                        <ul className="list-disc pl-5 space-y-1">
                            <li>Identitas akun: nama lengkap, alamat email, dan nomor telepon/WhatsApp (opsional).</li>
                            <li>Data operasional kebun: nama kebun, luas lahan, catatan panen TBS, harga RAM, dan transaksi kas.</li>
                            <li>Log keamanan: catatan audit akses akun, rotasi sesi, dan alamat IP untuk deteksi penyalahgunaan.</li>
                        </ul>
                    </section>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">3. Keamanan & Isolasi Multi-Tenant</h2>
                        <p>
                            Kata sandi di-hash menggunakan <code className="text-xs font-mono text-ink">scrypt</code> dengan verifikasi
                            konstan waktu. Seluruh data cloud dipisahkan ketat berdasarkan <code className="text-xs font-mono text-ink">workspace_id</code>,
                            dilindungi Row Level Security (RLS) default deny-all di database produksi, dan dikirim melalui
                            enkripsi HTTPS/TLS. Kami tidak pernah menjual data kebun atau data pribadi Anda kepada pihak ketiga.
                        </p>
                    </section>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">4. Hak Subjek Data (UU PDP)</h2>
                        <ul className="list-disc pl-5 space-y-1">
                            <li><strong className="text-ink">Hak Akses & Portabilitas:</strong> Anda dapat mengunduh seluruh data Anda dalam format JSON kapan saja melalui menu <em>Akun &amp; Sync</em>.</li>
                            <li><strong className="text-ink">Hak Perbaikan:</strong> Anda dapat memperbarui profil, nama kebun, dan catatan transaksi secara langsung.</li>
                            <li><strong className="text-ink">Hak Penghapusan:</strong> Anda dapat menghapus akun dan seluruh workspace milik Anda secara permanen dari menu <em>Akun &amp; Sync</em>.</li>
                            <li><strong className="text-ink">Pemberitahuan Insiden:</strong> Apabila terjadi kegagalan pelindungan data pribadi, kami berkomitmen menyampaikan pemberitahuan tertulis paling lambat 3x24 jam sesuai Pasal 46 UU PDP.</li>
                        </ul>
                    </section>

                    <footer className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted">
                        <span>Kontak Privasi: privasi@sawitkalkulator.id</span>
                        <Link to="/terms" className="font-bold text-palm hover:underline">
                            Baca Ketentuan Layanan
                        </Link>
                    </footer>
                </article>
            </div>
        </div>
    );
}
