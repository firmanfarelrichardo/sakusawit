import { ArrowLeft, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function TermsPage() {
    return (
        <div className="min-h-[100dvh] bg-canvas text-ink px-4 py-8 sm:py-12">
            <div className="w-full max-w-3xl mx-auto space-y-6 min-w-0">
                <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Kembali ke SAKU
                </Link>

                <article className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-6">
                    <header className="flex items-start gap-3 border-b border-line pb-5">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-palm-soft text-palm shrink-0">
                            <FileText className="h-6 w-6" />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-xl sm:text-2xl font-extrabold text-ink">
                                Ketentuan Layanan SAKU
                            </h1>
                            <p className="text-xs sm:text-sm text-ink-muted mt-1">
                                Berlaku efektif sejak 22 Desember 2026 · Wilayah Hukum Republik Indonesia
                            </p>
                        </div>
                    </header>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">1. Ruang Lingkup Layanan</h2>
                        <p>
                            SAKU (Sawit, Analisis, Kas, Untung) menyediakan kalkulator panen Tandan Buah Segar (TBS), pencatatan buku kas
                            kebun sawit, perhitungan Harga Pokok Produksi (HPP/kg), serta sinkronisasi cloud lintas
                            perangkat (Web, PWA, dan Android).
                        </p>
                    </section>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">2. Akurasi Perhitungan & Tanggung Jawab Pengguna</h2>
                        <p>
                            Seluruh perhitungan memakai aritmetika desimal eksak dengan pembulatan standar Rupiah.
                            Namun, pengguna tetap bertanggung jawab memeriksa kesesuaian berat timbangan, potongan
                            sortasi, harga RAM/PKS, dan nota fisik bersama pembeli atau mandor di lapangan.
                        </p>
                    </section>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">3. Akun, Kolaborasi Tim, & Penggunaan Wajar</h2>
                        <p>
                            Pemilik workspace bertanggung jawab menjaga kerahasiaan kata sandi serta mengelola izin
                            akses anggota (Pemilik, Manajer, Mandor). Dilarang menyalahgunakan API, mencoba mengakses
                            data workspace lain, atau mengunggah berkas berbahaya.
                        </p>
                    </section>

                    <section className="space-y-2 text-sm leading-relaxed text-ink-muted">
                        <h2 className="text-base font-bold text-ink">4. Paket Layanan & Perubahan</h2>
                        <p>
                            Fitur dasar kalkulator dan buku kas offline tersedia gratis. Fitur kolaborasi lanjutan,
                            lampiran nota, atau kuota bisnis dapat mengikuti ketentuan paket berlangganan yang berlaku.
                        </p>
                    </section>

                    <footer className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted">
                        <span>Bantuan: dukungan@sawitkalkulator.id</span>
                        <Link to="/privacy-policy" className="font-semibold text-palm hover:underline">
                            Baca Kebijakan Privasi
                        </Link>
                    </footer>
                </article>
            </div>
        </div>
    );
}
