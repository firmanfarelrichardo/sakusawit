import { formatIdr, formatKg, formatNumberId } from '@sawit/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit3, MapPin, Plus, Trash2, Trees, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { useAuth } from '@/context/AuthContext';
import { localDb, type LocalEstate } from '@/db/localDb';
import { deleteEstateLocal, saveEstateLocal } from '@/db/localRepo';

const ESTATE_BADGE_STYLES = [
    'bg-lime-accent text-[#13241b]',
    'bg-palm-soft text-palm',
    'bg-sky-soft text-sky-ink',
    'bg-amber-soft text-amber-earth',
];

export default function EstatesPage() {
    const { showFlash } = useAuth();
    const estates = useLiveQuery(() => localDb.estates.filter((e) => !e.deletedAt).sortBy('name'), []) ?? [];
    const harvests = useLiveQuery(() => localDb.harvests.filter((h) => !h.deletedAt).toArray(), []) ?? [];

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<LocalEstate | null>(null);
    const [pendingDeleteEstate, setPendingDeleteEstate] = useState<LocalEstate | null>(null);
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

    const handleDelete = (est: LocalEstate) => {
        setPendingDeleteEstate(est);
    };

    const totalArea = estates.reduce((s, e) => s + e.areaHectares, 0);
    const totalTrees = estates.reduce((s, e) => s + (e.treeCount ?? 0), 0);

    return (
        <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Kebun & Blok Sawit</h1>
                        <p className="text-sm text-ink-muted mt-1">
                            Total {estates.length} lokasi kebun • Luas gabungan{' '}
                            <span className="font-num font-bold text-ink">{formatNumberId(totalArea)} Ha</span>
                            {totalTrees > 0 && (
                                <>
                                    {' '}
                                    • <span className="font-num font-bold text-ink">{formatNumberId(totalTrees, 0)}</span> pokok
                                </>
                            )}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => (showForm ? setShowForm(false) : openCreate())}
                        className="btn-primary-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold cursor-pointer"
                    >
                        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{showForm ? 'Tutup Form' : 'Tambah Kebun / Blok'}</span>
                    </button>
                </div>

                {showForm && (
                    <form
                        onSubmit={(e) => void handleSubmit(e)}
                        className="animate-pop-in glass-card-strong rounded-[28px] p-5 sm:p-6 space-y-4"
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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-bold font-num"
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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-num"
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
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm font-num"
                                />
                            </div>
                            <div className="sm:col-span-2 space-y-1.5">
                                <label className="block text-xs font-semibold text-ink-muted">Lokasi Desa / Kecamatan</label>
                                <input
                                    type="text"
                                    value={locationLabel}
                                    onChange={(e) => setLocationLabel(e.target.value)}
                                    placeholder="Desa Suka Maju, Kampar"
                                    className="glass-input w-full h-11 rounded-2xl px-3.5 text-sm"
                                />
                            </div>
                        </div>
                        <div className="flex flex-wrap justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowForm(false)}
                                className="btn-glass-pill h-11 rounded-full px-5 text-sm font-bold text-ink-muted cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                className="btn-primary-pill h-11 rounded-full px-6 text-sm font-bold cursor-pointer"
                            >
                                Simpan Kebun
                            </button>
                        </div>
                    </form>
                )}

                {estates.length === 0 ? (
                    <div className="glass-card rounded-[28px] p-10 text-center space-y-3">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-palm-soft text-palm">
                            <Trees className="h-5 w-5" strokeWidth={1.85} />
                        </div>
                        <p className="text-sm font-bold text-ink">Belum ada kebun tercatat</p>
                        <p className="text-xs text-ink-muted">
                            Tambahkan blok atau lokasi kebun sawit agar laporan produktivitas Ton/Ha dan HPP lebih akurat.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {estates.map((est, idx) => {
                            const estHarvests = harvests.filter((h) => h.estateUuid === est.clientUuid);
                            const totalKg = estHarvests.reduce((s, h) => s + h.netWeightKg, 0);
                            const totalNet = estHarvests.reduce((s, h) => s + h.netRevenueIdr, 0);
                            const age = est.plantingYear ? new Date().getFullYear() - est.plantingYear : null;
                            const badgeStyle = ESTATE_BADGE_STYLES[idx % ESTATE_BADGE_STYLES.length];
                            const initials = est.name.trim().slice(0, 2).toUpperCase();

                            return (
                                <article
                                    key={est.clientUuid}
                                    className="animate-card-in glass-card-interactive glass-card rounded-[28px] p-5 flex flex-col justify-between gap-4 min-w-0"
                                    style={{ animationDelay: `${Math.min(idx * 55, 275)}ms` }}
                                >
                                    <div className="space-y-3.5 min-w-0">
                                        <div className="flex items-start justify-between gap-2.5">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span
                                                    className={`inline-flex h-11 w-11 items-center justify-center rounded-full text-xs font-extrabold tracking-tight shrink-0 shadow-xs ${badgeStyle}`}
                                                >
                                                    {initials}
                                                </span>
                                                <div className="min-w-0">
                                                    <h3 className="text-base font-extrabold text-ink truncate">{est.name}</h3>
                                                    {est.locationLabel && (
                                                        <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted truncate">
                                                            <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
                                                            <span className="truncate">{est.locationLabel}</span>
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="glass-chip rounded-full px-3 py-1 text-xs font-bold text-palm font-num shrink-0">
                                                {formatNumberId(est.areaHectares)} Ha
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap gap-2 text-xs text-ink-muted">
                                            {est.treeCount && (
                                                <span className="glass-chip inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold font-num text-ink">
                                                    <Trees className="h-3.5 w-3.5 text-palm" strokeWidth={1.85} />
                                                    {formatNumberId(est.treeCount, 0)} pokok
                                                </span>
                                            )}
                                            {age !== null && age >= 0 && (
                                                <span className="glass-chip rounded-full px-3 py-1 font-semibold font-num text-ink">
                                                    Umur ~{age} thn
                                                </span>
                                            )}
                                        </div>

                                        <div className="glass-inset rounded-2xl p-3.5 grid grid-cols-2 gap-3 text-xs">
                                            <div className="min-w-0">
                                                <p className="text-ink-muted">Total Panen ({estHarvests.length}x)</p>
                                                <p className="font-bold text-ink font-num mt-0.5 truncate">
                                                    {formatKg(totalKg)}
                                                </p>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-ink-muted">Akumulasi Bersih</p>
                                                <p className="font-bold text-palm font-num mt-0.5 truncate">
                                                    {formatIdr(totalNet)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 pt-2 border-t border-line">
                                        <button
                                            type="button"
                                            onClick={() => openEdit(est)}
                                            className="btn-glass-pill flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-bold cursor-pointer"
                                        >
                                            <Edit3 className="h-3.5 w-3.5" strokeWidth={1.85} />
                                            Edit Kebun
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(est)}
                                            className="btn-glass-pill inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                                            aria-label={`Hapus ${est.name}`}
                                        >
                                            <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                <ConfirmDeleteModal
                    open={pendingDeleteEstate !== null}
                    title="Hapus Kebun?"
                    description={`Hapus kebun "${pendingDeleteEstate?.name ?? ''}"? Data transaksi/panen lama tetap tersimpan.`}
                    onClose={() => setPendingDeleteEstate(null)}
                    onConfirm={async () => {
                        if (!pendingDeleteEstate) return;
                        await deleteEstateLocal(pendingDeleteEstate.clientUuid);
                        showFlash('success', 'Kebun dihapus.');
                    }}
                />
            </div>
    );
}
