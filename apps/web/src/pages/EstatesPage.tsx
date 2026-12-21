import { formatIdr, formatKg, formatNumberId } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit3, MapPin, Plus, Trash2, Trees, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { localDb, type LocalEstate } from '@/db/localDb';
import { deleteEstateLocal, saveEstateLocal } from '@/db/localRepo';
import AppShell from '@/layouts/AppShell';

export default function EstatesPage() {
    const { showFlash } = useAuth();
    const estates = useLiveQuery(() => localDb.estates.filter((e) => !e.deletedAt).sortBy('name'), []) ?? [];
    const harvests = useLiveQuery(() => localDb.harvests.filter((h) => !h.deletedAt).toArray(), []) ?? [];

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<LocalEstate | null>(null);
    const [name, setName] = useState('');
    const [area, setArea] = useState('2');
    const [trees, setTrees] = useState('');
    const [year, setYear] = useState('');
    const [locationLabel, setLocationLabel] = useState('');

    const openCreate = () => {
        setEditing(null);
        setName('');
        setArea('2');
        setTrees('');
        setYear('');
        setLocationLabel('');
        setShowForm(true);
    };

    const openEdit = (est: LocalEstate) => {
        setEditing(est);
        setName(est.name);
        setArea(String(est.areaHectares));
        setTrees(est.treeCount ? String(est.treeCount) : '');
        setYear(est.plantingYear ? String(est.plantingYear) : '');
        setLocationLabel(est.locationLabel ?? '');
        setShowForm(true);
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        await saveEstateLocal({
            clientUuid: editing?.clientUuid,
            name,
            areaHectares: Number.parseFloat(area) || 0,
            treeCount: trees ? Number.parseInt(trees, 10) : null,
            plantingYear: year ? Number.parseInt(year, 10) : null,
            locationLabel: locationLabel.trim() || null,
            isActive: true,
        });
        setShowForm(false);
        setEditing(null);
        showFlash('success', editing ? 'Data kebun diperbarui.' : 'Kebun baru berhasil ditambahkan.');
    };

    const handleDelete = async (est: LocalEstate) => {
        if (!window.confirm(`Hapus kebun "${est.name}"?`)) return;
        await deleteEstateLocal(est.clientUuid);
        showFlash('success', 'Kebun dihapus.');
    };

    const totalArea = estates.reduce((s, e) => s + e.areaHectares, 0);

    return (
        <AppShell>
            <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Kebun & Blok Sawit</h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Total {estates.length} lokasi kebun • Luas gabungan {formatNumberId(totalArea)} Ha.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => (showForm ? setShowForm(false) : openCreate())}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-palm px-4 text-sm font-bold text-white hover:bg-palm-hover cursor-pointer"
                    >
                        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{showForm ? 'Tutup Form' : 'Tambah Kebun / Blok'}</span>
                    </button>
                </div>

                {showForm && (
                    <form
                        onSubmit={(e) => void handleSubmit(e)}
                        className="rounded-2xl border border-palm/30 bg-surface p-4 sm:p-6 space-y-4"
                    >
                        <h2 className="text-base font-bold text-ink">
                            {editing ? `Edit Kebun: ${editing.name}` : 'Tambah Kebun Baru'}
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Nama Kebun</label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Blok Selatan"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Luas (Hektar)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    required
                                    value={area}
                                    onChange={(e) => setArea(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm font-bold tabular-nums"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Jumlah Pokok</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={trees}
                                    onChange={(e) => setTrees(e.target.value)}
                                    placeholder="260"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm tabular-nums"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Tahun Tanam</label>
                                <input
                                    type="number"
                                    min="1960"
                                    max="2100"
                                    value={year}
                                    onChange={(e) => setYear(e.target.value)}
                                    placeholder="2016"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm tabular-nums"
                                />
                            </div>
                            <div className="sm:col-span-2 space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Lokasi Desa / Kecamatan</label>
                                <input
                                    type="text"
                                    value={locationLabel}
                                    onChange={(e) => setLocationLabel(e.target.value)}
                                    placeholder="Desa Suka Maju, Kampar"
                                    className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowForm(false)}
                                className="h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink-muted cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                className="h-11 rounded-xl bg-palm px-6 text-sm font-bold text-white hover:bg-palm-hover cursor-pointer"
                            >
                                Simpan Kebun
                            </button>
                        </div>
                    </form>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {estates.map((est) => {
                        const estHarvests = harvests.filter((h) => h.estateUuid === est.clientUuid);
                        const totalKg = estHarvests.reduce((s, h) => s + h.netWeightKg, 0);
                        const totalNet = estHarvests.reduce((s, h) => s + h.netRevenueIdr, 0);
                        const age = est.plantingYear ? new Date().getFullYear() - est.plantingYear : null;

                        return (
                            <article
                                key={est.clientUuid}
                                className="rounded-2xl border border-line bg-surface p-5 flex flex-col justify-between gap-4 min-w-0"
                            >
                                <div className="space-y-2.5 min-w-0">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <h3 className="text-base font-extrabold text-ink truncate">{est.name}</h3>
                                            {est.locationLabel && (
                                                <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted truncate">
                                                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                                                    <span className="truncate">{est.locationLabel}</span>
                                                </p>
                                            )}
                                        </div>
                                        <span className="rounded-lg bg-palm-soft px-2.5 py-1 text-xs font-bold text-palm tabular-nums shrink-0">
                                            {formatNumberId(est.areaHectares)} Ha
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap gap-2 text-xs text-ink-muted">
                                        {est.treeCount && (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-1 font-medium tabular-nums">
                                                <Trees className="h-3.5 w-3.5" />
                                                {formatNumberId(est.treeCount, 0)} pokok
                                            </span>
                                        )}
                                        {age !== null && age >= 0 && (
                                            <span className="rounded-md bg-surface-muted px-2 py-1 font-medium tabular-nums">
                                                Umur ~{age} thn
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line text-xs">
                                        <div>
                                            <p className="text-ink-muted">Total Panen ({estHarvests.length}x)</p>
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
                                        onClick={() => openEdit(est)}
                                        className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas text-xs font-bold text-ink hover:bg-surface-muted cursor-pointer"
                                    >
                                        <Edit3 className="h-3.5 w-3.5" />
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleDelete(est)}
                                        className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-line text-ink-muted hover:border-danger/30 hover:bg-danger-soft hover:text-danger cursor-pointer"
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
