export interface DefaultCategoryDef {
    type: 'income' | 'expense';
    groupName: string;
    name: string;
    slug: string;
}

export const DEFAULT_PALM_CATEGORIES: readonly DefaultCategoryDef[] = [
    { type: 'income', groupName: 'Penjualan Panen', name: 'Penjualan TBS', slug: 'penjualan-tbs' },
    { type: 'income', groupName: 'Penjualan Panen', name: 'Penjualan Brondolan', slug: 'penjualan-brondolan' },
    { type: 'income', groupName: 'Lainnya', name: 'Pemasukan Kebun Lainnya', slug: 'pemasukan-lainnya' },

    { type: 'expense', groupName: 'Biaya Panen', name: 'Upah Panen (Dodos/Egrek)', slug: 'upah-panen' },
    { type: 'expense', groupName: 'Biaya Panen', name: 'Ongkos Langsir', slug: 'ongkos-langsir' },
    { type: 'expense', groupName: 'Biaya Panen', name: 'Muat & Angkut Truk', slug: 'muat-angkut' },
    { type: 'expense', groupName: 'Biaya Panen', name: 'Potongan RAM / Kasbon / Iuran', slug: 'potongan-lain-panen' },

    { type: 'expense', groupName: 'Perawatan Kebun', name: 'Pupuk (NPK/Urea/KCl/Dolomit)', slug: 'pupuk' },
    { type: 'expense', groupName: 'Perawatan Kebun', name: 'Herbisida & Semprot Gulma', slug: 'herbisida-semprot' },
    { type: 'expense', groupName: 'Perawatan Kebun', name: 'Upah Babat, Pruning & Piringan', slug: 'babat-pruning' },

    { type: 'expense', groupName: 'Operasional & Aset', name: 'Alat Kebun & Perbaikan', slug: 'alat-perbaikan' },
    { type: 'expense', groupName: 'Operasional & Aset', name: 'BBM & Transportasi Operasional', slug: 'bbm-operasional' },
    { type: 'expense', groupName: 'Operasional & Aset', name: 'Cicilan, Pajak PBB & Lainnya', slug: 'operasional-lainnya' },
] as const;
