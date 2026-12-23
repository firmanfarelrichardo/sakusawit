import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import {
    calculateTbsHarvest,
    DEFAULT_PALM_CATEGORIES,
    formatIdr,
    formatNumberId,
    generateUuid,
} from '@sawit/shared';
import { hashPassword } from '../src/common/password.util';

const prisma = new PrismaClient();

const DEMO_OWNER_EMAIL = 'demo@sakusawit.com';
const DEMO_MANAGER_EMAIL = 'manager@sakusawit.com';
const DEMO_FOREMAN_EMAIL = 'mandor@sakusawit.com';
const DEMO_PASSWORD = 'password';

// 1x1 pixel valid WebP image (base64) for dummy receipt attachment preview
const TINY_WEBP_DATA =
    'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=';

interface HarvestSeed {
    date: string;
    estateIdx: number;
    grossKg: number;
    tareKg: number;
    sortPct: number;
    pricePerKg: number;
    bunchCount: number | null;
    laborMode: 'per_kg' | 'fixed';
    laborRate: number;
    langsirMode: 'per_kg' | 'fixed';
    langsirRate: number;
    transportMode: 'per_kg' | 'fixed';
    transportRate: number;
    otherDeductionIdr: number;
    buyerRamName: string;
    notes: string;
    recorder: 'owner' | 'manager' | 'foreman';
}

const HARVEST_SEEDS: HarvestSeed[] = [
    // September 2026
    { date: '2026-09-05', estateIdx: 0, grossKg: 3420, tareKg: 120, sortPct: 3.0, pricePerKg: 2920, bunchCount: 185, laborMode: 'per_kg', laborRate: 220, langsirMode: 'per_kg', langsirRate: 80, transportMode: 'per_kg', transportRate: 110, otherDeductionIdr: 50000, buyerRamName: 'RAM Berkah Jaya', notes: 'Buah matang merata, hujan ringan pagi.', recorder: 'foreman' },
    { date: '2026-09-12', estateIdx: 1, grossKg: 2150, tareKg: 80, sortPct: 2.5, pricePerKg: 2950, bunchCount: 130, laborMode: 'per_kg', laborRate: 220, langsirMode: 'fixed', langsirRate: 150000, transportMode: 'per_kg', transportRate: 100, otherDeductionIdr: 0, buyerRamName: 'RAM Tani Sejahtera', notes: 'Rotasi panen 10 hari.', recorder: 'foreman' },
    { date: '2026-09-19', estateIdx: 2, grossKg: 4850, tareKg: 150, sortPct: 3.5, pricePerKg: 2980, bunchCount: 235, laborMode: 'per_kg', laborRate: 230, langsirMode: 'per_kg', langsirRate: 90, transportMode: 'fixed', transportRate: 450000, otherDeductionIdr: 75000, buyerRamName: 'PKS Sumber Makmur', notes: 'Pengiriman langsung ke PKS.', recorder: 'owner' },
    { date: '2026-09-26', estateIdx: 3, grossKg: 1280, tareKg: 50, sortPct: 4.0, pricePerKg: 2850, bunchCount: 115, laborMode: 'fixed', laborRate: 300000, langsirMode: 'per_kg', langsirRate: 75, transportMode: 'per_kg', transportRate: 100, otherDeductionIdr: 0, buyerRamName: 'RAM Berkah Jaya', notes: 'Panen pokok muda BJR ~10 kg.', recorder: 'manager' },

    // Oktober 2026
    { date: '2026-10-03', estateIdx: 0, grossKg: 3680, tareKg: 120, sortPct: 2.5, pricePerKg: 3010, bunchCount: 198, laborMode: 'per_kg', laborRate: 220, langsirMode: 'per_kg', langsirRate: 80, transportMode: 'per_kg', transportRate: 110, otherDeductionIdr: 0, buyerRamName: 'RAM Berkah Jaya', notes: 'Kualitas buah bagus.', recorder: 'foreman' },
    { date: '2026-10-10', estateIdx: 2, grossKg: 5120, tareKg: 160, sortPct: 3.0, pricePerKg: 3050, bunchCount: 250, laborMode: 'per_kg', laborRate: 230, langsirMode: 'per_kg', langsirRate: 90, transportMode: 'fixed', transportRate: 480000, otherDeductionIdr: 50000, buyerRamName: 'PKS Sumber Makmur', notes: 'Puncak produksi semester 2.', recorder: 'owner' },
    { date: '2026-10-17', estateIdx: 1, grossKg: 2390, tareKg: 90, sortPct: 2.0, pricePerKg: 3040, bunchCount: 142, laborMode: 'per_kg', laborRate: 220, langsirMode: 'fixed', langsirRate: 160000, transportMode: 'per_kg', transportRate: 100, otherDeductionIdr: 0, buyerRamName: 'RAM Tani Sejahtera', notes: 'Sortasi rendah, buah merah.', recorder: 'foreman' },
    { date: '2026-10-24', estateIdx: 0, grossKg: 3540, tareKg: 110, sortPct: 3.0, pricePerKg: 3080, bunchCount: 190, laborMode: 'per_kg', laborRate: 220, langsirMode: 'per_kg', langsirRate: 85, transportMode: 'per_kg', transportRate: 110, otherDeductionIdr: 30000, buyerRamName: 'RAM Berkah Jaya', notes: 'Potongan kasbon pemanen Rp 30rb.', recorder: 'manager' },
    { date: '2026-10-31', estateIdx: 3, grossKg: 1420, tareKg: 60, sortPct: 3.5, pricePerKg: 2990, bunchCount: 124, laborMode: 'fixed', laborRate: 320000, langsirMode: 'per_kg', langsirRate: 75, transportMode: 'per_kg', transportRate: 100, otherDeductionIdr: 0, buyerRamName: 'RAM Berkah Jaya', notes: 'Panen akhir bulan.', recorder: 'foreman' },

    // November 2026
    { date: '2026-11-06', estateIdx: 2, grossKg: 4980, tareKg: 150, sortPct: 3.0, pricePerKg: 3120, bunchCount: 242, laborMode: 'per_kg', laborRate: 230, langsirMode: 'per_kg', langsirRate: 90, transportMode: 'fixed', transportRate: 480000, otherDeductionIdr: 0, buyerRamName: 'PKS Sumber Makmur', notes: 'Harga naik di awal November.', recorder: 'owner' },
    { date: '2026-11-13', estateIdx: 0, grossKg: 3710, tareKg: 120, sortPct: 2.5, pricePerKg: 3140, bunchCount: 202, laborMode: 'per_kg', laborRate: 225, langsirMode: 'per_kg', langsirRate: 85, transportMode: 'per_kg', transportRate: 110, otherDeductionIdr: 40000, buyerRamName: 'RAM Berkah Jaya', notes: 'Kondisi jalan kebun kering.', recorder: 'foreman' },
    { date: '2026-11-20', estateIdx: 1, grossKg: 2480, tareKg: 80, sortPct: 2.5, pricePerKg: 3110, bunchCount: 148, laborMode: 'per_kg', laborRate: 225, langsirMode: 'fixed', langsirRate: 165000, transportMode: 'per_kg', transportRate: 105, otherDeductionIdr: 0, buyerRamName: 'RAM Tani Sejahtera', notes: 'Angkut lancar 1 rit pickup.', recorder: 'manager' },
    { date: '2026-11-27', estateIdx: 2, grossKg: 4620, tareKg: 140, sortPct: 4.0, pricePerKg: 3150, bunchCount: 220, laborMode: 'per_kg', laborRate: 230, langsirMode: 'per_kg', langsirRate: 95, transportMode: 'fixed', transportRate: 500000, otherDeductionIdr: 60000, buyerRamName: 'PKS Sumber Makmur', notes: 'Hujan deras, sortasi agak tinggi.', recorder: 'owner' },

    // Desember 2026 (bulan berjalan)
    { date: '2026-12-03', estateIdx: 0, grossKg: 3890, tareKg: 130, sortPct: 2.5, pricePerKg: 3180, bunchCount: 210, laborMode: 'per_kg', laborRate: 230, langsirMode: 'per_kg', langsirRate: 85, transportMode: 'per_kg', transportRate: 110, otherDeductionIdr: 0, buyerRamName: 'RAM Berkah Jaya', notes: 'Panen awal Desember.', recorder: 'foreman' },
    { date: '2026-12-08', estateIdx: 3, grossKg: 1550, tareKg: 60, sortPct: 3.0, pricePerKg: 3090, bunchCount: 132, laborMode: 'fixed', laborRate: 340000, langsirMode: 'per_kg', langsirRate: 80, transportMode: 'per_kg', transportRate: 105, otherDeductionIdr: 0, buyerRamName: 'RAM Berkah Jaya', notes: 'Tandan makin berat setelah pemupukan.', recorder: 'foreman' },
    { date: '2026-12-12', estateIdx: 1, grossKg: 2610, tareKg: 90, sortPct: 2.0, pricePerKg: 3190, bunchCount: 154, laborMode: 'per_kg', laborRate: 230, langsirMode: 'fixed', langsirRate: 170000, transportMode: 'per_kg', transportRate: 105, otherDeductionIdr: 25000, buyerRamName: 'RAM Tani Sejahtera', notes: 'Buah sangat bagus.', recorder: 'manager' },
    { date: '2026-12-17', estateIdx: 2, grossKg: 5240, tareKg: 160, sortPct: 2.5, pricePerKg: 3220, bunchCount: 256, laborMode: 'per_kg', laborRate: 235, langsirMode: 'per_kg', langsirRate: 90, transportMode: 'fixed', transportRate: 500000, otherDeductionIdr: 0, buyerRamName: 'PKS Sumber Makmur', notes: 'Rekor harga Desember Rp 3.220/kg.', recorder: 'owner' },
    { date: '2026-12-21', estateIdx: 0, grossKg: 3960, tareKg: 120, sortPct: 2.0, pricePerKg: 3200, bunchCount: null, laborMode: 'per_kg', laborRate: 230, langsirMode: 'per_kg', langsirRate: 85, transportMode: 'per_kg', transportRate: 110, otherDeductionIdr: 50000, buyerRamName: 'RAM Berkah Jaya', notes: 'Panen terbaru minggu ini.', recorder: 'owner' },
];

interface StandaloneTxSeed {
    date: string;
    estateIdx: number | null;
    type: 'income' | 'expense';
    slug: string;
    amountIdr: number;
    description: string;
    recorder: 'owner' | 'manager' | 'foreman';
}

const STANDALONE_TX_SEEDS: StandaloneTxSeed[] = [
    // September 2026
    { date: '2026-09-08', estateIdx: 0, type: 'expense', slug: 'pupuk', amountIdr: 4250000, description: 'Beli 10 zak NPK Phonska + 5 zak Dolomit', recorder: 'owner' },
    { date: '2026-09-14', estateIdx: 2, type: 'expense', slug: 'herbisida-semprot', amountIdr: 980000, description: 'Herbisida Roundup 4 jerigen + upah semprot', recorder: 'foreman' },
    { date: '2026-09-21', estateIdx: 0, type: 'income', slug: 'penjualan-brondolan', amountIdr: 640000, description: 'Jual brondolan 160 kg @ Rp 4.000', recorder: 'foreman' },
    { date: '2026-09-28', estateIdx: null, type: 'expense', slug: 'bbm-operasional', amountIdr: 450000, description: 'Solar pickup & motor langsir bulan September', recorder: 'manager' },

    // Oktober 2026
    { date: '2026-10-05', estateIdx: 1, type: 'expense', slug: 'babat-pruning', amountIdr: 1450000, description: 'Upah babat gawangan & pruning 3.2 ha', recorder: 'foreman' },
    { date: '2026-10-12', estateIdx: 2, type: 'expense', slug: 'pupuk', amountIdr: 5600000, description: 'Pemupukan KCl & Urea Blok C (6 ha)', recorder: 'owner' },
    { date: '2026-10-18', estateIdx: null, type: 'income', slug: 'sewa-angkutan', amountIdr: 1200000, description: 'Sewa truk angkut kebun tetangga 2 rit', recorder: 'owner' },
    { date: '2026-10-25', estateIdx: null, type: 'expense', slug: 'alat-perbaikan', amountIdr: 620000, description: 'Beli 2 mata egrek & las gerobak angkong', recorder: 'manager' },

    // November 2026
    { date: '2026-11-04', estateIdx: 3, type: 'expense', slug: 'pupuk', amountIdr: 2350000, description: 'Pupuk NPK Mutiara untuk tanaman muda Blok D', recorder: 'owner' },
    { date: '2026-11-11', estateIdx: 0, type: 'expense', slug: 'herbisida-semprot', amountIdr: 760000, description: 'Semprot piringan Blok A', recorder: 'foreman' },
    { date: '2026-11-16', estateIdx: 2, type: 'income', slug: 'penjualan-brondolan', amountIdr: 820000, description: 'Jual brondolan bersih 205 kg @ Rp 4.000', recorder: 'foreman' },
    { date: '2026-11-22', estateIdx: null, type: 'expense', slug: 'iuran-kud', amountIdr: 350000, description: 'Iuran bulanan koperasi & perbaikan jalan kebun', recorder: 'manager' },
    { date: '2026-11-28', estateIdx: null, type: 'expense', slug: 'bbm-operasional', amountIdr: 520000, description: 'BBM operasional & oli mesin babat', recorder: 'manager' },

    // Desember 2026
    { date: '2026-12-04', estateIdx: 1, type: 'expense', slug: 'babat-pruning', amountIdr: 1100000, description: 'Pruning pelepah & bersih piringan Blok B', recorder: 'foreman' },
    { date: '2026-12-10', estateIdx: 0, type: 'expense', slug: 'pupuk', amountIdr: 3900000, description: 'Beli Dolomit & Borat semester akhir', recorder: 'owner' },
    { date: '2026-12-15', estateIdx: null, type: 'income', slug: 'pemasukan-lainnya', amountIdr: 1500000, description: 'SHU akhir tahun kelompok tani sawit', recorder: 'owner' },
    { date: '2026-12-19', estateIdx: null, type: 'expense', slug: 'operasional-lainnya', amountIdr: 850000, description: 'Pelunasan PBB lahan & administrasi surat', recorder: 'owner' },
    { date: '2026-12-22', estateIdx: 2, type: 'income', slug: 'penjualan-brondolan', amountIdr: 910000, description: 'Jual brondolan segar 220 kg', recorder: 'foreman' },
];

async function main() {
    console.log('Membersihkan data demo lama (jika ada)...');
    const existingUsers = await prisma.user.findMany({
        where: {
            email: {
                in: [
                    DEMO_OWNER_EMAIL,
                    DEMO_MANAGER_EMAIL,
                    DEMO_FOREMAN_EMAIL,
                    'demo@sawit.id',
                    'manager@sawit.id',
                    'mandor@sawit.id',
                ],
            },
        },
    });
    const existingIds = existingUsers.map((u) => u.id);
    if (existingIds.length > 0) {
        await prisma.workspace.deleteMany({ where: { ownerUserId: { in: existingIds } } });
        await prisma.user.deleteMany({ where: { id: { in: existingIds } } });
    }

    const passwordHash = await hashPassword(DEMO_PASSWORD);

    const [owner, manager, foreman] = await Promise.all([
        prisma.user.create({
            data: {
                name: 'Budi Santoso (Demo)',
                email: DEMO_OWNER_EMAIL,
                phone: '081299887766',
                passwordHash,
            },
        }),
        prisma.user.create({
            data: {
                name: 'Siti Aminah (Manajer)',
                email: DEMO_MANAGER_EMAIL,
                phone: '081299887767',
                passwordHash,
            },
        }),
        prisma.user.create({
            data: {
                name: 'Joko Susilo (Mandor)',
                email: DEMO_FOREMAN_EMAIL,
                phone: '081299887768',
                passwordHash,
            },
        }),
    ]);

    const userMap = { owner, manager, foreman };

    const workspace = await prisma.workspace.create({
        data: {
            clientUuid: generateUuid(),
            name: 'Kebun Sawit Berkah',
            planTier: 'pro',
            defaultRegion: 'Riau',
            ownerUserId: owner.id,
        },
    });

    await prisma.workspaceMember.createMany({
        data: [
            { workspaceId: workspace.id, userId: owner.id, role: 'owner' },
            { workspaceId: workspace.id, userId: manager.id, role: 'manager' },
            { workspaceId: workspace.id, userId: foreman.id, role: 'foreman' },
        ],
    });

    const estates = await Promise.all([
        prisma.estate.create({
            data: {
                workspaceId: workspace.id,
                clientUuid: generateUuid(),
                name: 'Blok A - Sei Tapung',
                areaHectares: 4.5,
                treeCount: 610,
                plantingYear: 2015,
                locationLabel: 'Kampar, Riau',
                isActive: true,
            },
        }),
        prisma.estate.create({
            data: {
                workspaceId: workspace.id,
                clientUuid: generateUuid(),
                name: 'Blok B - Tanah Datar',
                areaHectares: 3.2,
                treeCount: 430,
                plantingYear: 2017,
                locationLabel: 'Kampar, Riau',
                isActive: true,
            },
        }),
        prisma.estate.create({
            data: {
                workspaceId: workspace.id,
                clientUuid: generateUuid(),
                name: 'Blok C - Plasma Inti',
                areaHectares: 6.0,
                treeCount: 810,
                plantingYear: 2012,
                locationLabel: 'Pelalawan, Riau',
                isActive: true,
            },
        }),
        prisma.estate.create({
            data: {
                workspaceId: workspace.id,
                clientUuid: generateUuid(),
                name: 'Blok D - Replanting Muda',
                areaHectares: 2.5,
                treeCount: 340,
                plantingYear: 2021,
                locationLabel: 'Siak, Riau',
                isActive: true,
            },
        }),
        prisma.estate.create({
            data: {
                workspaceId: workspace.id,
                clientUuid: generateUuid(),
                name: 'Blok E - Lahan Lama (Nonaktif)',
                areaHectares: 1.5,
                treeCount: 180,
                plantingYear: 2004,
                locationLabel: 'Rokan Hulu, Riau',
                isActive: false,
            },
        }),
    ]);

    const categoryRecords = await Promise.all([
        ...DEFAULT_PALM_CATEGORIES.map((cat) =>
            prisma.transactionCategory.create({
                data: {
                    workspaceId: workspace.id,
                    clientUuid: generateUuid(),
                    type: cat.type,
                    groupName: cat.groupName,
                    name: cat.name,
                    slug: cat.slug,
                    isSystemDefault: true,
                },
            }),
        ),
        prisma.transactionCategory.create({
            data: {
                workspaceId: workspace.id,
                clientUuid: generateUuid(),
                type: 'income',
                groupName: 'Lainnya',
                name: 'Sewa Angkutan Truk',
                slug: 'sewa-angkutan',
                isSystemDefault: false,
            },
        }),
        prisma.transactionCategory.create({
            data: {
                workspaceId: workspace.id,
                clientUuid: generateUuid(),
                type: 'expense',
                groupName: 'Operasional & Aset',
                name: 'Iuran Koperasi KUD',
                slug: 'iuran-kud',
                isSystemDefault: false,
            },
        }),
    ]);

    const catBySlug = new Map(categoryRecords.map((c) => [c.slug, c]));
    console.log('Membuat catatan panen & transaksi terkait...');
    const createdHarvestIds: number[] = [];
    const txBatch: Array<{
        workspaceId: number;
        estateId: number | null;
        harvestRecordId?: number;
        categoryId: number;
        recordedByUserId: number;
        clientUuid: string;
        idempotencyKey: string;
        type: string;
        amountIdr: bigint;
        transactionDate: string;
        description: string;
    }> = [];
    const priceBatch: Array<{
        workspaceId: number;
        clientUuid: string;
        province: string;
        regency: string | null;
        buyerName: string;
        pricePerKg: bigint;
        effectiveDate: string;
        notes: string;
    }> = [];

    for (const h of HARVEST_SEEDS) {
        const estate = estates[h.estateIdx];
        const recorder = userMap[h.recorder];
        const clientUuid = generateUuid();
        const idempotencyKey = clientUuid;

        const calc = calculateTbsHarvest({
            grossWeightKg: h.grossKg,
            tareWeightKg: h.tareKg,
            sortationPercent: h.sortPct,
            pricePerKg: h.pricePerKg,
            bunchCount: h.bunchCount,
            laborMode: h.laborMode,
            laborRate: h.laborRate,
            langsirMode: h.langsirMode,
            langsirRate: h.langsirRate,
            transportMode: h.transportMode,
            transportRate: h.transportRate,
            otherDeductionIdr: h.otherDeductionIdr,
        });

        const harvest = await prisma.harvestRecord.create({
            data: {
                workspaceId: workspace.id,
                estateId: estate.id,
                recordedByUserId: recorder.id,
                clientUuid,
                idempotencyKey,
                harvestDate: h.date,
                grossWeightKg: calc.grossWeightKg,
                tareWeightKg: calc.tareWeightKg,
                sortationPercent: calc.sortationPercent,
                sortationWeightKg: calc.sortationWeightKg,
                netWeightKg: calc.netWeightKg,
                bunchCount: calc.bunchCount,
                bjrKg: calc.bjrKg,
                pricePerKgSnapshot: BigInt(calc.pricePerKgSnapshot),
                grossRevenueIdr: BigInt(calc.grossRevenueIdr),
                harvestLaborIdr: BigInt(calc.harvestLaborIdr),
                langsirIdr: BigInt(calc.langsirIdr),
                transportIdr: BigInt(calc.transportIdr),
                otherDeductionIdr: BigInt(calc.otherDeductionIdr),
                harvestCostTotalIdr: BigInt(calc.harvestCostTotalIdr),
                netRevenueIdr: BigInt(calc.netRevenueIdr),
                laborMode: h.laborMode,
                laborRate: BigInt(h.laborRate),
                langsirMode: h.langsirMode,
                langsirRate: BigInt(h.langsirRate),
                transportMode: h.transportMode,
                transportRate: BigInt(h.transportRate),
                buyerRamName: h.buyerRamName,
                notes: h.notes,
            },
        });
        createdHarvestIds.push(harvest.id);

        const summaryLabel = `${formatNumberId(calc.netWeightKg, 2)} kg @ ${formatIdr(calc.pricePerKgSnapshot)} (${h.buyerRamName})`;

        const tbsIncomeCat = catBySlug.get('penjualan-tbs');
        if (calc.grossRevenueIdr > 0 && tbsIncomeCat) {
            txBatch.push({
                workspaceId: workspace.id,
                estateId: estate.id,
                harvestRecordId: harvest.id,
                categoryId: tbsIncomeCat.id,
                recordedByUserId: recorder.id,
                clientUuid: generateUuid(),
                idempotencyKey: `${idempotencyKey}:income`,
                type: 'income',
                amountIdr: BigInt(calc.grossRevenueIdr),
                transactionDate: h.date,
                description: `Panen TBS: ${summaryLabel}`,
            });
        }

        const expenseItems: Array<{ slug: string; amount: number; label: string }> = [
            { slug: 'upah-panen', amount: calc.harvestLaborIdr, label: 'Upah Panen TBS' },
            { slug: 'ongkos-langsir', amount: calc.langsirIdr, label: 'Ongkos Langsir Panen' },
            { slug: 'muat-angkut', amount: calc.transportIdr, label: 'Ongkos Muat & Angkut Panen' },
            { slug: 'potongan-lain-panen', amount: calc.otherDeductionIdr, label: 'Potongan Lain / Kasbon Panen' },
        ];

        for (const item of expenseItems) {
            const cat = catBySlug.get(item.slug);
            if (item.amount > 0 && cat) {
                txBatch.push({
                    workspaceId: workspace.id,
                    estateId: estate.id,
                    harvestRecordId: harvest.id,
                    categoryId: cat.id,
                    recordedByUserId: recorder.id,
                    clientUuid: generateUuid(),
                    idempotencyKey: `${idempotencyKey}:${item.slug}`,
                    type: 'expense',
                    amountIdr: BigInt(item.amount),
                    transactionDate: h.date,
                    description: `${item.label} (${summaryLabel})`,
                });
            }
        }

        priceBatch.push({
            workspaceId: workspace.id,
            clientUuid: harvest.clientUuid,
            province: 'Riau',
            regency: estate.locationLabel,
            buyerName: h.buyerRamName,
            pricePerKg: BigInt(calc.pricePerKgSnapshot),
            effectiveDate: h.date,
            notes: `Tercatat otomatis dari panen ${summaryLabel}`,
        });
    }

    for (const tx of STANDALONE_TX_SEEDS) {
        const cat = catBySlug.get(tx.slug);
        if (!cat) continue;
        const estate = tx.estateIdx !== null ? estates[tx.estateIdx] : null;
        const recorder = userMap[tx.recorder];
        const clientUuid = generateUuid();

        txBatch.push({
            workspaceId: workspace.id,
            estateId: estate?.id ?? null,
            categoryId: cat.id,
            recordedByUserId: recorder.id,
            clientUuid,
            idempotencyKey: clientUuid,
            type: tx.type,
            amountIdr: BigInt(tx.amountIdr),
            transactionDate: tx.date,
            description: tx.description,
        });
    }

    await prisma.transaction.createMany({ data: txBatch });
    await prisma.tbsPriceReference.createMany({ data: priceBatch });

    // 3 lampiran nota dummy pada 3 panen terakhir
    const tinyBuf = Buffer.from(TINY_WEBP_DATA, 'base64');
    const tinySha256 = createHash('sha256').update(tinyBuf).digest('hex');
    await prisma.receiptAttachment.createMany({
        data: createdHarvestIds.slice(-3).map((harvestId) => {
            const attUuid = generateUuid();
            return {
                workspaceId: workspace.id,
                harvestRecordId: harvestId,
                clientUuid: attUuid,
                storageKey: `receipts/${workspace.clientUuid}/${attUuid}.webp`,
                mimeType: 'image/webp',
                sizeBytes: tinyBuf.byteLength,
                sha256: tinySha256,
                dataBase64: TINY_WEBP_DATA,
            };
        }),
    });

    // Riwayat pembayaran paket Pro
    await prisma.paymentEvent.create({
        data: {
            workspaceId: workspace.id,
            provider: 'qris',
            externalEventId: `QRIS-DEMO-${Date.now()}`,
            targetPlan: 'pro',
            amountIdr: BigInt(49000),
            status: 'paid',
        },
    });

    console.log('Seed demo selesai!');
    console.log(`Owner   : ${DEMO_OWNER_EMAIL} / ${DEMO_PASSWORD}`);
    console.log(`Manajer : ${DEMO_MANAGER_EMAIL} / ${DEMO_PASSWORD}`);
    console.log(`Mandor  : ${DEMO_FOREMAN_EMAIL} / ${DEMO_PASSWORD}`);
    console.log(`Data    : ${estates.length} kebun, ${HARVEST_SEEDS.length} panen, ${STANDALONE_TX_SEEDS.length} transaksi kas mandiri, 3 lampiran nota.`);
}

main()
    .catch((err) => {
        console.error(err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
