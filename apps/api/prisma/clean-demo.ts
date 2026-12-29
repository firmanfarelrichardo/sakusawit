import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEMO_EMAILS = [
    'demo@sakusawit.com',
    'manager@sakusawit.com',
    'mandor@sakusawit.com',
    'demo@sawit.id',
    'manager@sawit.id',
    'mandor@sawit.id',
];

async function main() {
    const demoUsers = await prisma.user.findMany({
        where: { email: { in: DEMO_EMAILS } },
        select: { id: true, email: true },
    });

    if (demoUsers.length === 0) {
        console.log('Tidak ada akun demo ditemukan di database. Database sudah bersih.');
        return;
    }

    const userIds = demoUsers.map((u) => u.id);
    const demoWorkspaces = await prisma.workspace.findMany({
        where: { ownerUserId: { in: userIds } },
        select: { id: true, name: true },
    });
    const workspaceIds = demoWorkspaces.map((w) => w.id);

    await prisma.$transaction(async (tx) => {
        if (workspaceIds.length > 0 || userIds.length > 0) {
            await tx.auditLog.deleteMany({
                where: {
                    OR: [
                        ...(workspaceIds.length > 0 ? [{ workspaceId: { in: workspaceIds } }] : []),
                        { actorUserId: { in: userIds } },
                    ],
                },
            });
        }
        if (workspaceIds.length > 0) {
            // Cascade deletes estates, categories, harvests, transactions, personal prices,
            // refresh tokens, receipt attachments, payment events, and memberships.
            await tx.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
        }
        await tx.user.deleteMany({ where: { id: { in: userIds } } });
    });

    console.log(
        `Berhasil menghapus ${demoUsers.length} akun demo (${demoUsers.map((u) => u.email).join(', ')}) ` +
            `dan ${demoWorkspaces.length} workspace demo beserta seluruh data turunannya. ` +
            'Akun pengguna nyata & referensi harga TBS publik tetap aman.',
    );
}

main()
    .catch((err) => {
        console.error(err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
