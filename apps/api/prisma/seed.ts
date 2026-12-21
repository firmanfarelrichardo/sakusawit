import { PrismaClient } from '@prisma/client';
import { todayIsoDate } from '@sawit/shared';

const prisma = new PrismaClient();

const PUBLIC_REFERENCES = [
    {
        clientUuid: '10000000-0000-4000-8000-000000000001',
        province: 'Riau',
        regency: 'Kampar / Pelalawan',
        buyerName: 'Referensi Disbun Riau (Swadaya)',
        treeAgeYears: 10,
        pricePerKg: BigInt(3150),
        notes: 'Referensi indikatif umur puncak 10-20 tahun; ubah sesuai nota RAM Anda.',
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000002',
        province: 'Sumatera Utara',
        regency: 'Labuhanbatu / Asahan',
        buyerName: 'Referensi RAM Swadaya Sumut',
        treeAgeYears: 10,
        pricePerKg: BigInt(3020),
        notes: 'Referensi indikatif TBS swadaya.',
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000003',
        province: 'Jambi',
        regency: 'Muaro Jambi / Bungo',
        buyerName: 'Referensi Disbun Jambi',
        treeAgeYears: 10,
        pricePerKg: BigInt(3080),
        notes: 'Referensi indikatif TBS swadaya.',
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000004',
        province: 'Kalimantan Tengah',
        regency: 'Kotawaringin Timur',
        buyerName: 'Referensi RAM Kalteng',
        treeAgeYears: 10,
        pricePerKg: BigInt(2940),
        notes: 'Referensi indikatif TBS swadaya.',
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000005',
        province: 'Kalimantan Barat',
        regency: 'Sanggau / Ketapang',
        buyerName: 'Referensi RAM Kalbar',
        treeAgeYears: 10,
        pricePerKg: BigInt(2890),
        notes: 'Referensi indikatif TBS swadaya.',
    },
];

async function main() {
    const today = todayIsoDate();
    for (const ref of PUBLIC_REFERENCES) {
        await prisma.tbsPriceReference.upsert({
            where: { clientUuid: ref.clientUuid },
            update: {
                pricePerKg: ref.pricePerKg,
                effectiveDate: today,
                notes: ref.notes,
            },
            create: {
                workspaceId: null,
                ...ref,
                effectiveDate: today,
            },
        });
    }
    console.log(`Seeded ${PUBLIC_REFERENCES.length} public TBS price references.`);
}

main()
    .catch((err) => {
        console.error(err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
