import { PrismaClient } from '@prisma/client';

const EXPECTED_TABLES = [
    'users',
    'workspaces',
    'workspace_members',
    'estates',
    'tbs_price_references',
    'harvest_records',
    'transaction_categories',
    'transactions',
    'audit_logs',
    'refresh_tokens',
    'receipt_attachments',
    'payment_events',
];

async function main() {
    const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
    if (!dbUrl || !dbUrl.startsWith('postgres')) {
        console.error('ERROR: Setel DIRECT_URL atau DATABASE_URL PostgreSQL produksi (Neon/Supabase) di apps/api/.env terlebih dahulu.');
        process.exit(1);
    }

    const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    try {
        const tables = await prisma.$queryRaw<Array<{ tablename: string; rowsecurity: boolean }>>`
            SELECT tablename, rowsecurity
            FROM pg_tables
            WHERE schemaname = 'public'
              AND tablename = ANY(${EXPECTED_TABLES})
            ORDER BY tablename;
        `;

        const foundMap = new Map(tables.map((t) => [t.tablename, t.rowsecurity]));
        let hasFailure = false;

        for (const table of EXPECTED_TABLES) {
            if (!foundMap.has(table)) {
                console.error(`[FAIL] Tabel public.${table} tidak ditemukan.`);
                hasFailure = true;
            } else if (!foundMap.get(table)) {
                console.error(`[FAIL] RLS belum aktif pada public.${table}.`);
                hasFailure = true;
            } else {
                console.log(`[OK]   public.${table} — ada & RLS aktif`);
            }
        }

        const rolePrivs = await prisma.$queryRaw<
            Array<{ tablename: string; anon_sel: boolean; auth_sel: boolean }>
        >`
            SELECT
                tablename,
                CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
                     THEN has_table_privilege('anon', format('public.%I', tablename), 'SELECT')
                     ELSE false END AS anon_sel,
                CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
                     THEN has_table_privilege('authenticated', format('public.%I', tablename), 'SELECT')
                     ELSE false END AS auth_sel
            FROM pg_tables
            WHERE schemaname = 'public'
              AND tablename = ANY(${EXPECTED_TABLES})
            ORDER BY tablename;
        `;

        for (const row of rolePrivs) {
            if (row.anon_sel || row.auth_sel) {
                console.error(
                    `[FAIL] Role anon/authenticated masih punya akses SELECT pada public.${row.tablename}`,
                );
                hasFailure = true;
            }
        }

        const publicPriceCount = await prisma.tbsPriceReference.count({
            where: { workspaceId: null, deletedAt: null },
        });
        console.log(`[INFO] Referensi harga TBS publik tersimpan: ${publicPriceCount} baris`);

        if (hasFailure) {
            process.exit(1);
        }
        console.log('VERIFIKASI SUPABASE POSTGRESQL + RLS DENY-ALL: LULUS 100%.');
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
