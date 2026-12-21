import { Head, router, useForm } from '@inertiajs/react';
import { Edit3, MapPin, Plus, Trash2, Trees, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import AppShell from '@/layouts/AppShell';
import { formatIdr, formatKg, formatNumberId } from '@/lib/format';
import type { Estate } from '@/types/sawit';

interface EstatesPageProps {
    estates: Estate[];
}

export default function EstatesIndex({ estates }: EstatesPageProps) {
    const [showForm, setShowForm] = useState(false);
    const [editingEstate, setEditingEstate] = useState<Estate | null>(null);

    const { data, setData, post, put, processing, errors, reset } = useForm({
        name: '',
        area_hectares: '2',
        tree_count: '',
        planting_year: '',
        location_label: '',
    });

    const openCreate = () => {
        setEditingEstate(null);
        reset();
        setShowForm(true);
    };

    const openEdit = (estate: Estate) => {
        setEditingEstate(estate);
        setData({
            name: estate.name,
            area_hectares: String(estate.area_hectares),
            tree_count: estate.tree_count ? String(estate.tree_count) : '',
            planting_year: estate.planting_year ? String(estate.planting_year) : '',
            location_label: estate.location_label ?? '',
        });
        setShowForm(true);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (editingEstate) {
            put(`/estates/${editingEstate.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setShowForm(false);
                    setEditingEstate(null);
                    reset();
                },
            });
            return;
        }

        post('/estates', {
            preserveScroll: true,
            onSuccess: () => {
                setShowForm(false);
                reset();
            },
        });
    };

    const handleDelete = (estate: Estate) => {
        if (!window.confirm(`Hapus kebun "${estate.name}"? Catatan panen lama tetap tersimpan di Buku Kas.`)) {
            return;
        }
        router.delete(`/estates/${estate.id}`, { preserveScroll: true });
    };

    const totalArea = estates.reduce((sum, e) => sum + Number(e.area_hectares || 0), 0);

    return (
        <AppShell>
            <Head title="Manajemen Kebun Sawit" />

            <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                            Kebun & Blok Sawit
                        </h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Total {estates.length} lokasi kebun • Luas gabungan {formatNumberId(totalArea)} Ha.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => (showForm ? setShowForm(false) : openCreate())}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover transition-colors cursor-pointer"
                    >
                        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{showForm ? 'Tutup Form' : 'Tambah Kebun / Blok'}</span>
                    </button>
                </div>

                {showForm && (
                    <form
                        onSubmit={handleSubmit}
                        className="rounded-2xl border border-palm/30 bg-surface p-4 sm:p-6 space-y-4"
                    >
                        <h2 className="text-base font-bold text-ink">
                            {editingEstate ? `Edit Kebun: ${editingEstate.name}` : 'Tambah Kebun / Blok Baru'}
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="estate_name" className="block text-xs font-semibold text-ink-muted">
                                    Nama Kebun / Blok
                                </label>
                                <input
                                    id="estate_name"
                                    type="text"
                                    required
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    placeholder="Contoh: Kebun Blok B (Sungai)"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink"
                                />
                                {errors.name && <p className="text-xs text-danger">{errors.name}</p>}
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="estate_area" className="block text-xs font-semibold text-ink-muted">
                                    Luas Lahan (Hektar)
                                </label>
                                <input
                                    id="estate_area"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    required
                                    value={data.area_hectares}
                                    onChange={(e) => setData('area_hectares', e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-bold tabular-nums text-ink"
                                />
                                {errors.area_hectares && <p className="text-xs text-danger">{errors.area_hectares}</p>}
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="estate_trees" className="block text-xs font-semibold text-ink-muted">
                                    Jumlah Pokok / Pohon (Opsional)
                                </label>
                                <input
                                    id="estate_trees"
                                    type="number"
                                    min="0"
                                    value={data.tree_count}
                                    onChange={(e) => setData('tree_count', e.target.value)}
                                    placeholder="Misal: 260"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm tabular-nums text-ink"
                                />
                            </div>

                            <div className="space-y-1.5 min-w-0">
                                <label htmlFor="estate_year" className="block text-xs font-semibold text-ink-muted">
                                    Tahun Tanam (Opsional)
                                </label>
                                <input
                                    id="estate_year"
                                    type="number"
                                    min="1960"
                                    max="2100"
                                    value={data.planting_year}
                                    onChange={(e) => setData('planting_year', e.target.value)}
                                    placeholder="Misal: 2016"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm tabular-nums text-ink"
                                />
                            </div>

                            <div className="sm:col-span-2 space-y-1.5 min-w-0">
                                <label htmlFor="estate_location" className="block text-xs font-semibold text-ink-muted">
                                    Lokasi Desa / Kecamatan (Opsional)
                                </label>
                                <input
                                    id="estate_location"
                                    type="text"
                                    value={data.location_label}
                                    onChange={(e) => setData('location_label', e.target.value)}
                                    placeholder="Contoh: Desa Suka Maju, Kampar"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowForm(false)}
                                className="h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink-muted hover:text-ink cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={processing}
                                className="h-11 rounded-xl bg-palm px-6 text-sm font-bold text-white hover:bg-palm-hover disabled:opacity-60 cursor-pointer"
                            >
                                {processing ? 'Menyimpan...' : editingEstate ? 'Simpan Perubahan' : 'Tambah Kebun'}
                            </button>
                        </div>
                    </form>
                )}

                {/* Estates Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {estates.map((estate) => {
                        const totalKg = Number(estate.harvest_records_sum_net_weight_kg || 0);
                        const totalNet = Number(estate.harvest_records_sum_net_revenue_idr || 0);
                        const age = estate.planting_year ? new Date().getFullYear() - estate.planting_year : null;

                        return (
                            <article
                                key={estate.id}
                                className="rounded-2xl border border-line bg-surface p-5 flex flex-col justify-between gap-4 min-w-0"
                            >
                                <div className="space-y-2.5 min-w-0">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <h3 className="text-base font-extrabold text-ink truncate">{estate.name}</h3>
                                            {estate.location_label && (
                                                <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted truncate">
                                                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                                                    <span className="truncate">{estate.location_label}</span>
                                                </p>
                                            )}
                                        </div>
                                        <span className="rounded-lg bg-palm-soft px-2.5 py-1 text-xs font-bold text-palm tabular-nums shrink-0">
                                            {formatNumberId(estate.area_hectares)} Ha
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap gap-2 text-xs text-ink-muted">
                                        {estate.tree_count && (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-1 font-medium tabular-nums">
                                                <Trees className="h-3.5 w-3.5" />
                                                {formatNumberId(estate.tree_count, 0)} pokok
                                            </span>
                                        )}
                                        {age !== null && age >= 0 && (
                                            <span className="rounded-md bg-surface-muted px-2 py-1 font-medium tabular-nums">
                                                Umur ~{age} thn (Tanam {estate.planting_year})
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line text-xs">
                                        <div>
                                            <p className="text-ink-muted">Total Panen ({estate.harvest_records_count ?? 0}x)</p>
                                            <p className="font-bold text-ink tabular-nums mt-0.5">{formatKg(totalKg)}</p>
                                        </div>
                                        <div>
                                            <p className="text-ink-muted">Akumulasi Bersih</p>
                                            <p className="font-bold text-palm tabular-nums mt-0.5">{formatIdr(totalNet)}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-2 border-t border-line">
                                    <button
                                        type="button"
                                        onClick={() => openEdit(estate)}
                                        className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas text-xs font-bold text-ink hover:bg-surface-muted cursor-pointer"
                                    >
                                        <Edit3 className="h-3.5 w-3.5" />
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(estate)}
                                        className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-line text-ink-muted hover:border-danger/30 hover:bg-danger-soft hover:text-danger cursor-pointer"
                                        title="Hapus kebun"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            </div>
        </AppShell>
    );
}
