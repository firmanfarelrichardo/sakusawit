import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { generateUuid } from '@sawit/shared';
import { AppModule } from '../src/app.module';
import { signBillingWebhook } from '../src/billing/billing.controller';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';

const testDbPath = path.resolve(__dirname, '../prisma/test-e2e.db');
const testDbUrl = `file:${testDbPath.replace(/\\/g, '/')}`;

describe('SAKU (Sawit, Analisis, Kas, Untung) NestJS API E2E (Security, Multi-Tenant, Atomic Ledger, Delta Sync, UU PDP)', () => {
    let app: INestApplication;
    let prisma: PrismaService;

    beforeAll(async () => {
        process.env.NODE_ENV = 'test';
        process.env.DATABASE_URL = testDbUrl;
        process.env.JWT_SECRET = 'test-only-super-secret-jwt-key-minimum-32-chars-ok';
        process.env.JWT_EXPIRES_IN = '1d';

        if (fs.existsSync(testDbPath)) {
            fs.unlinkSync(testDbPath);
        }

        execSync('npx prisma db push --skip-generate', {
            cwd: path.resolve(__dirname, '..'),
            env: { ...process.env, DATABASE_URL: testDbUrl },
            stdio: 'pipe',
        });

        const moduleRef = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleRef.createNestApplication();
        configureApp(app);
        await app.init();

        prisma = app.get(PrismaService);
    });

    beforeEach(async () => {
        await prisma.auditLog.deleteMany();
        await prisma.transaction.deleteMany();
        await prisma.harvestRecord.deleteMany();
        await prisma.tbsPriceReference.deleteMany();
        await prisma.transactionCategory.deleteMany();
        await prisma.estate.deleteMany();
        await prisma.workspaceMember.deleteMany();
        await prisma.workspace.deleteMany();
        await prisma.user.deleteMany();
    });

    afterAll(async () => {
        await app?.close();
        if (fs.existsSync(testDbPath)) {
            try {
                fs.unlinkSync(testDbPath);
            } catch {
                // Ignore Windows file lock on cleanup
            }
        }
    });

    async function registerUser(email: string, name: string, password = 'SawitPassword123!') {
        const res = await request(app.getHttpServer())
            .post('/api/v1/auth/register')
            .send({ name, email, region: 'Riau', password })
            .expect(201);
        return res.body as {
            accessToken: string;
            user: { id: number; email: string; name: string };
            workspace: { id: number; clientUuid: string; name: string; planTier: string };
        };
    }

    it('serves public TBS price references without login and applies OWASP security headers', async () => {
        await prisma.tbsPriceReference.create({
            data: {
                workspaceId: null,
                clientUuid: generateUuid(),
                province: 'Riau',
                buyerName: 'Referensi Riau',
                pricePerKg: BigInt(3150),
                effectiveDate: '2026-12-21',
            },
        });

        const res = await request(app.getHttpServer())
            .get('/api/v1/public/price-references')
            .expect(200);

        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-frame-options']).toBe('DENY');
        expect(res.body.data).toHaveLength(1);
        expect(res.body.data[0].pricePerKg).toBe(3150);
    });

    it('registers user, auto-provisions personal workspace/estate/13 categories, authenticates JWT, and logs audit', async () => {
        const auth = await registerUser('budi@sawit.test', 'Pak Budi');

        expect(auth.accessToken).toBeTruthy();
        expect(auth.workspace.planTier).toBe('free');

        const meRes = await request(app.getHttpServer())
            .get('/api/v1/auth/me')
            .set('Authorization', `Bearer ${auth.accessToken}`)
            .expect(200);

        expect(meRes.body.user.email).toBe('budi@sawit.test');

        const estatesRes = await request(app.getHttpServer())
            .get('/api/v1/estates')
            .set('Authorization', `Bearer ${auth.accessToken}`)
            .expect(200);
        expect(estatesRes.body.data).toHaveLength(1);
        expect(estatesRes.body.data[0].name).toBe('Kebun Utama');

        const audits = await prisma.auditLog.findMany({ where: { actorUserId: auth.user.id } });
        expect(audits.some((a) => a.action === 'auth.registered')).toBe(true);

        // Wrong password rejected
        await request(app.getHttpServer())
            .post('/api/v1/auth/login')
            .send({ email: 'budi@sawit.test', password: 'WrongPassword!' })
            .expect(401);
    });

    it('blocks cross-tenant IDOR on estates and validates negative hectares', async () => {
        const userA = await registerUser('a@sawit.test', 'Petani A');
        const userB = await registerUser('b@sawit.test', 'Petani B');

        // Reject negative hectares
        await request(app.getHttpServer())
            .post('/api/v1/estates')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ name: 'Invalid', areaHectares: -2 })
            .expect(400);

        const estatesA = await request(app.getHttpServer())
            .get('/api/v1/estates')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);
        const estateUuidA = estatesA.body.data[0].clientUuid;

        // User B cannot update or delete User A's estate
        await request(app.getHttpServer())
            .put(`/api/v1/estates/${estateUuidA}`)
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .send({ name: 'Hijacked', areaHectares: 50 })
            .expect(404);

        await request(app.getHttpServer())
            .delete(`/api/v1/estates/${estateUuidA}`)
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .expect(404);
    });

    it('records harvest atomically, ignores tampered client totals, enforces idempotency, and keeps price snapshots immutable', async () => {
        const userA = await registerUser('panen@sawit.test', 'Petani Panen');
        const userB = await registerUser('other@sawit.test', 'Petani Lain');

        const estatesA = await request(app.getHttpServer())
            .get('/api/v1/estates')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);
        const estateUuidA = estatesA.body.data[0].clientUuid;

        const key = generateUuid();
        const payload = {
            idempotencyKey: key,
            estateUuid: estateUuidA,
            harvestDate: '2026-12-20',
            grossWeightKg: 1500,
            tareWeightKg: 0,
            sortationPercent: 3,
            pricePerKg: 2850,
            bunchCount: 100,
            laborMode: 'per_kg',
            laborRate: 200,
            langsirMode: 'per_kg',
            langsirRate: 50,
            transportMode: 'per_kg',
            transportRate: 100,
            otherDeductionIdr: 25000,
            buyerRamName: 'RAM Berkah',
            // Tampered fields must be ignored
            grossRevenueIdr: 999999999,
            netRevenueIdr: 999999999,
        };

        const res1 = await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send(payload)
            .expect(201);

        expect(res1.body.data.netWeightKg).toBe(1455);
        expect(res1.body.data.pricePerKgSnapshot).toBe(2850);
        expect(res1.body.data.grossRevenueIdr).toBe(4146750);
        expect(res1.body.data.harvestCostTotalIdr).toBe(534250);
        expect(res1.body.data.netRevenueIdr).toBe(3612500);

        // Idempotent retry creates zero duplicates
        const res2 = await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send(payload)
            .expect(201);
        expect(res2.body.data.clientUuid).toBe(res1.body.data.clientUuid);

        const txCount = await prisma.transaction.count({ where: { workspaceId: userA.workspace.id } });
        expect(txCount).toBe(5);

        // Cross-tenant foreign estateUuid rejected
        await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .send({
                idempotencyKey: generateUuid(),
                estateUuid: estateUuidA,
                harvestDate: '2026-12-20',
                grossWeightKg: 500,
                pricePerKg: 2900,
            })
            .expect(400);

        // Updating price reference never mutates saved snapshot
        await prisma.tbsPriceReference.updateMany({
            where: { workspaceId: userA.workspace.id },
            data: { pricePerKg: BigInt(3900) },
        });
        const savedHarvest = await prisma.harvestRecord.findFirstOrThrow({
            where: { workspaceId: userA.workspace.id },
        });
        expect(Number(savedHarvest.pricePerKgSnapshot)).toBe(2850);
        expect(Number(savedHarvest.grossRevenueIdr)).toBe(4146750);
    });

    it('computes HPP/kg profit report accurately and exports tenant-isolated, formula-safe CSV', async () => {
        const userA = await registerUser('report-a@sawit.test', 'Petani Laporan A');
        const userB = await registerUser('report-b@sawit.test', 'Petani Laporan B');

        const estatesA = await request(app.getHttpServer())
            .get('/api/v1/estates')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);
        const estateUuidA = estatesA.body.data[0].clientUuid;

        // 2000 kg @ 3000 = 6,000,000 gross, labor 200/kg = 400,000
        await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                idempotencyKey: generateUuid(),
                estateUuid: estateUuidA,
                harvestDate: '2026-12-10',
                grossWeightKg: 2000,
                pricePerKg: 3000,
                laborMode: 'per_kg',
                laborRate: 200,
            })
            .expect(201);

        // Fertilizer 2,500,000 with formula-injection payload test
        await request(app.getHttpServer())
            .post('/api/v1/transactions')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                estateUuid: estateUuidA,
                categorySlug: 'pupuk',
                type: 'expense',
                amountIdr: 2500000,
                transactionDate: '2026-12-12',
                description: '=CMD|Pupuk NPK',
            })
            .expect(201);

        // Tenant B secret transaction
        await request(app.getHttpServer())
            .post('/api/v1/transactions')
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .send({
                categorySlug: 'pupuk',
                type: 'expense',
                amountIdr: 9999999,
                transactionDate: '2026-12-12',
                description: 'RAHASIA TENANT B',
            })
            .expect(201);

        const reportRes = await request(app.getHttpServer())
            .get('/api/v1/reports/summary?from=2026-12-01&to=2026-12-31')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);

        expect(reportRes.body.data.totalIncomeIdr).toBe(6000000);
        expect(reportRes.body.data.totalExpenseIdr).toBe(2900000);
        expect(reportRes.body.data.netProfitIdr).toBe(3100000);
        expect(reportRes.body.data.hppPerKg).toBe(1450);
        expect(reportRes.body.data.averagePricePerKg).toBe(3000);
        expect(reportRes.body.data.marginPerKg).toBe(1550);
        expect(reportRes.body.data.yieldTonPerHectare).toBe(1);

        const csvRes = await request(app.getHttpServer())
            .get('/api/v1/reports/export.csv?from=2026-12-01&to=2026-12-31')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);

        expect(csvRes.text).toContain("'=CMD|Pupuk NPK");
        expect(csvRes.text).not.toContain('RAHASIA TENANT B');
    });

    it('handles bidirectional offline Delta Sync (push offline estate/harvest/tx, pull delta, and propagate soft-delete)', async () => {
        const user = await registerUser('sync@sawit.test', 'Petani Offline');

        const offlineEstateUuid = generateUuid();
        const offlineHarvestUuid = generateUuid();
        const offlineTxUuid = generateUuid();

        const pushRes = await request(app.getHttpServer())
            .post('/api/v1/sync/push')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .send({
                estates: [
                    {
                        clientUuid: offlineEstateUuid,
                        name: 'Blok Offline Selatan',
                        areaHectares: 3.5,
                        locationLabel: 'Kampar',
                    },
                ],
                harvests: [
                    {
                        clientUuid: offlineHarvestUuid,
                        idempotencyKey: offlineHarvestUuid,
                        estateUuid: offlineEstateUuid,
                        harvestDate: '2026-12-19',
                        grossWeightKg: 1000,
                        sortationPercent: 2,
                        pricePerKg: 3000,
                        laborMode: 'per_kg',
                        laborRate: 200,
                    },
                ],
                transactions: [
                    {
                        clientUuid: offlineTxUuid,
                        estateUuid: offlineEstateUuid,
                        categorySlug: 'pupuk',
                        type: 'expense',
                        amountIdr: 800000,
                        transactionDate: '2026-12-19',
                        description: 'Pupuk dibeli saat offline',
                    },
                ],
                priceReferences: [],
            })
            .expect(200);

        expect(pushRes.body.accepted.estates).toContain(offlineEstateUuid);
        expect(pushRes.body.accepted.harvests).toContain(offlineHarvestUuid);
        expect(pushRes.body.accepted.transactions).toContain(offlineTxUuid);

        // Full pull on Device 2
        const pull1 = await request(app.getHttpServer())
            .get('/api/v1/sync/pull')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .expect(200);

        expect(pull1.body.estates.some((e: { clientUuid: string }) => e.clientUuid === offlineEstateUuid)).toBe(true);
        const syncedHarvest = pull1.body.harvests.find(
            (h: { clientUuid: string }) => h.clientUuid === offlineHarvestUuid,
        );
        expect(syncedHarvest).toBeDefined();
        expect(syncedHarvest.netWeightKg).toBe(980);
        expect(syncedHarvest.grossRevenueIdr).toBe(2940000);

        const cursor = pull1.body.serverTimestamp;

        // Soft-delete transaction offline and push tombstone
        await new Promise((r) => setTimeout(r, 20));
        await request(app.getHttpServer())
            .post('/api/v1/sync/push')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .send({
                transactions: [
                    {
                        clientUuid: offlineTxUuid,
                        estateUuid: offlineEstateUuid,
                        categorySlug: 'pupuk',
                        type: 'expense',
                        amountIdr: 800000,
                        transactionDate: '2026-12-19',
                        deletedAt: new Date().toISOString(),
                    },
                ],
            })
            .expect(200);

        // Delta pull with since=cursor receives soft-deleted tombstone
        const pull2 = await request(app.getHttpServer())
            .get(`/api/v1/sync/pull?since=${encodeURIComponent(cursor)}`)
            .set('Authorization', `Bearer ${user.accessToken}`)
            .expect(200);

        const deletedTx = pull2.body.transactions.find(
            (t: { clientUuid: string }) => t.clientUuid === offlineTxUuid,
        );
        expect(deletedTx).toBeDefined();
        expect(deletedTx.deletedAt).not.toBeNull();
    });

    it('adopts untouched default Kebun Utama and avoids duplicate personal price reference when guest syncs first time', async () => {
        const user = await registerUser('guest-migrate@sawit.test', 'Petani Migrasi');
        const guestEstateUuid = generateUuid();
        const guestHarvestUuid = generateUuid();

        await request(app.getHttpServer())
            .post('/api/v1/sync/push')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .send({
                estates: [
                    {
                        clientUuid: guestEstateUuid,
                        name: 'Kebun Utama',
                        areaHectares: 2,
                        isActive: true,
                    },
                ],
                harvests: [
                    {
                        clientUuid: guestHarvestUuid,
                        idempotencyKey: guestHarvestUuid,
                        estateUuid: guestEstateUuid,
                        harvestDate: '2026-12-21',
                        grossWeightKg: 1500,
                        sortationPercent: 3,
                        pricePerKg: 2850,
                        laborMode: 'per_kg',
                        laborRate: 200,
                    },
                ],
                transactions: [],
                priceReferences: [],
            })
            .expect(200);

        const pullRes = await request(app.getHttpServer())
            .get('/api/v1/sync/pull')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .expect(200);

        const activeEstates = pullRes.body.estates.filter((e: { deletedAt: string | null }) => !e.deletedAt);
        expect(activeEstates).toHaveLength(1);
        expect(activeEstates[0].clientUuid).toBe(guestEstateUuid);

        const personalPrices = pullRes.body.priceReferences.filter((p: { isPublic: boolean }) => !p.isPublic);
        expect(personalPrices).toHaveLength(1);
        expect(personalPrices[0].clientUuid).toBe(guestHarvestUuid);
    });

    it('enforces UU PDP data export isolation and password-confirmed permanent account deletion', async () => {
        const userA = await registerUser('pdp-a@sawit.test', 'User PDP A', 'RahasiaPdp123!');
        const userB = await registerUser('pdp-b@sawit.test', 'User PDP B', 'RahasiaPdp123!');

        await request(app.getHttpServer())
            .post('/api/v1/estates')
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .send({ name: 'Kebun Rahasia B', areaHectares: 12 })
            .expect(201);

        const exportRes = await request(app.getHttpServer())
            .get('/api/v1/settings/export-data')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);

        expect(exportRes.body.user.email).toBe('pdp-a@sawit.test');
        expect(JSON.stringify(exportRes.body)).not.toContain('Kebun Rahasia B');

        // Wrong password fails
        await request(app.getHttpServer())
            .delete('/api/v1/settings/account')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ password: 'WrongPassword' })
            .expect(400);

        // Correct password permanently deletes user and workspace
        await request(app.getHttpServer())
            .delete('/api/v1/settings/account')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ password: 'RahasiaPdp123!' })
            .expect(200);

        const deletedUser = await prisma.user.findUnique({ where: { id: userA.user.id } });
        const deletedWs = await prisma.workspace.findUnique({ where: { id: userA.workspace.id } });
        expect(deletedUser).toBeNull();
        expect(deletedWs).toBeNull();
    });

    it('rotates refresh tokens, revokes all sessions on revoked-token reuse, and revokes on logout', async () => {
        const reg = await registerUser('refresh@sawit.test', 'Petani Refresh', 'PasswordKuat123!');
        expect(typeof reg.refreshToken).toBe('string');

        // Rotate refresh token once
        const rotated = await request(app.getHttpServer())
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: reg.refreshToken })
            .expect(200);
        expect(rotated.body.accessToken).toBeTruthy();
        expect(rotated.body.refreshToken).toBeTruthy();
        expect(rotated.body.refreshToken).not.toBe(reg.refreshToken);

        // Reusing the old revoked refresh token must fail AND revoke the rotated token too
        await request(app.getHttpServer())
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: reg.refreshToken })
            .expect(401);

        await request(app.getHttpServer())
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: rotated.body.refreshToken })
            .expect(401);

        // Fresh login then logout revokes the new refresh token
        const relogin = await request(app.getHttpServer())
            .post('/api/v1/auth/login')
            .send({ email: 'refresh@sawit.test', password: 'PasswordKuat123!' })
            .expect(200);

        await request(app.getHttpServer())
            .post('/api/v1/auth/logout')
            .set('Authorization', `Bearer ${relogin.body.accessToken}`)
            .expect(200);

        await request(app.getHttpServer())
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: relogin.body.refreshToken })
            .expect(401);
    });

    it('enforces multi-role RBAC: Owner invites Foreman, Foreman records harvest/expense but gets 403 on profit reports, income, estate delete, and account delete', async () => {
        const owner = await registerUser('owner-rbac@sawit.test', 'Pemilik Kebun', 'OwnerPass123!');

        // Owner invites new Foreman account into workspace
        const inviteRes = await request(app.getHttpServer())
            .post('/api/v1/members')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({
                email: 'mandor-rbac@sawit.test',
                name: 'Pak Mandor',
                password: 'MandorPass123!',
                role: 'foreman',
            })
            .expect(201);
        expect(inviteRes.body.data.role).toBe('foreman');

        // Foreman logs in and gets workspace with role=foreman
        const foremanLogin = await request(app.getHttpServer())
            .post('/api/v1/auth/login')
            .send({ email: 'mandor-rbac@sawit.test', password: 'MandorPass123!' })
            .expect(200);
        expect(foremanLogin.body.workspace.id).toBe(owner.workspace.id);
        expect(foremanLogin.body.workspace.role).toBe('foreman');
        const foremanToken = foremanLogin.body.accessToken as string;

        // Foreman CAN list estates, record harvest, and record field expense
        const estatesRes = await request(app.getHttpServer())
            .get('/api/v1/estates')
            .set('Authorization', `Bearer ${foremanToken}`)
            .expect(200);
        const estateUuid = estatesRes.body.data[0].clientUuid as string;

        await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${foremanToken}`)
            .send({
                estateUuid,
                harvestDate: '2026-12-22',
                grossWeightKg: 800,
                pricePerKg: 2700,
                idempotencyKey: `mandor-harvest-${Date.now()}`,
            })
            .expect(201);

        await request(app.getHttpServer())
            .post('/api/v1/transactions')
            .set('Authorization', `Bearer ${foremanToken}`)
            .send({
                estateUuid,
                categorySlug: 'pupuk',
                type: 'expense',
                amountIdr: 250000,
                transactionDate: '2026-12-22',
                description: 'Beli pupuk lapangan',
            })
            .expect(201);

        // Foreman MUST get 403 on profit reports, CSV export, manual income, estate delete, member invite, and account delete
        await request(app.getHttpServer())
            .get('/api/v1/reports/summary')
            .set('Authorization', `Bearer ${foremanToken}`)
            .expect(403);

        await request(app.getHttpServer())
            .get('/api/v1/reports/export.csv')
            .set('Authorization', `Bearer ${foremanToken}`)
            .expect(403);

        await request(app.getHttpServer())
            .post('/api/v1/transactions')
            .set('Authorization', `Bearer ${foremanToken}`)
            .send({
                estateUuid,
                categorySlug: 'penjualan-tbs',
                type: 'income',
                amountIdr: 1000000,
                transactionDate: '2026-12-22',
            })
            .expect(403);

        await request(app.getHttpServer())
            .delete(`/api/v1/estates/${estateUuid}`)
            .set('Authorization', `Bearer ${foremanToken}`)
            .expect(403);

        await request(app.getHttpServer())
            .post('/api/v1/members')
            .set('Authorization', `Bearer ${foremanToken}`)
            .send({ email: 'lain@sawit.test', name: 'Lain', password: 'Password123!', role: 'foreman' })
            .expect(403);

        await request(app.getHttpServer())
            .delete('/api/v1/settings/account')
            .set('Authorization', `Bearer ${foremanToken}`)
            .send({ password: 'MandorPass123!' })
            .expect(403);

        // Owner CAN still view reports & remove Foreman
        await request(app.getHttpServer())
            .get('/api/v1/reports/summary')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .expect(200);

        await request(app.getHttpServer())
            .delete(`/api/v1/members/${inviteRes.body.data.id}`)
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .expect(200);
    });

    it('validates RAM receipt photo uploads with magic-byte checks, 300 KB cap, randomized storage key, and tenant scoping', async () => {
        const userA = await registerUser('photo-a@sawit.test', 'Petani Foto A');
        const userB = await registerUser('photo-b@sawit.test', 'Petani Foto B');

        // Valid minimal JPEG magic bytes (FF D8 FF E0 ...)
        const validJpeg = Buffer.from([
            0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
        ]).toString('base64');

        const uploadOk = await request(app.getHttpServer())
            .post('/api/v1/attachments')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ mimeType: 'image/jpeg', base64Data: validJpeg })
            .expect(201);
        expect(uploadOk.body.data.storageKey).toMatch(/^receipts\/.+\.jpg$/);
        expect(uploadOk.body.data.mimeType).toBe('image/jpeg');

        // Valid minimal WebP magic bytes (RIFF....WEBP)
        const validWebp = Buffer.from([
            0x52, 0x49, 0x46, 0x46, 0x04, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
        ]).toString('base64');
        await request(app.getHttpServer())
            .post('/api/v1/attachments')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ mimeType: 'image/webp', base64Data: validWebp })
            .expect(201);

        // Spoofed HTML script claiming to be image/jpeg MUST be rejected (400)
        const spoofedHtml = Buffer.from('<script>alert(1)</script>').toString('base64');
        await request(app.getHttpServer())
            .post('/api/v1/attachments')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ mimeType: 'image/jpeg', base64Data: spoofedHtml })
            .expect(400);

        // Oversized > 300 KB JPEG MUST be rejected (400)
        const oversized = Buffer.alloc(310 * 1024, 0x00);
        oversized[0] = 0xff;
        oversized[1] = 0xd8;
        oversized[2] = 0xff;
        await request(app.getHttpServer())
            .post('/api/v1/attachments')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ mimeType: 'image/jpeg', base64Data: oversized.toString('base64') })
            .expect(400);

        // User B cannot see or delete User A's attachment
        const listB = await request(app.getHttpServer())
            .get('/api/v1/attachments')
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .expect(200);
        expect(listB.body.data).toHaveLength(0);

        await request(app.getHttpServer())
            .delete(`/api/v1/attachments/${uploadOk.body.data.clientUuid}`)
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .expect(404);
    });

    it('enforces freemium plan quotas and verifies HMAC-SHA256 billing webhooks against tampering and replay attacks', async () => {
        process.env.BILLING_WEBHOOK_SECRET = 'sawit-billing-webhook-secret-min-32-chars-ok';
        const owner = await registerUser('billing@sawit.test', 'Petani Billing');

        // Default workspace already has 1 estate ("Kebun Utama"). Free tier allows max 3 estates.
        await request(app.getHttpServer())
            .post('/api/v1/estates')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({ name: 'Kebun 2', areaHectares: 3 })
            .expect(201);
        await request(app.getHttpServer())
            .post('/api/v1/estates')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({ name: 'Kebun 3', areaHectares: 4 })
            .expect(201);
        // 4th estate MUST be blocked by free plan quota (403)
        await request(app.getHttpServer())
            .post('/api/v1/estates')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({ name: 'Kebun 4', areaHectares: 5 })
            .expect(403);

        // Create checkout intent
        const checkout = await request(app.getHttpServer())
            .post('/api/v1/billing/checkout')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({ targetPlan: 'pro', provider: 'qris' })
            .expect(201);

        const nowSec = Math.floor(Date.now() / 1000);
        const webhookPayload = {
            eventId: checkout.body.data.externalEventId as string,
            workspaceUuid: owner.workspace.clientUuid as string,
            provider: 'qris' as const,
            targetPlan: 'pro' as const,
            amountIdr: 49000,
            status: 'paid' as const,
            timestamp: nowSec,
        };

        // Tampered HMAC signature MUST be rejected (401)
        await request(app.getHttpServer())
            .post('/api/v1/billing/webhook')
            .set('x-sawit-signature', 'sha256=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef')
            .send(webhookPayload)
            .expect(401);

        // Stale timestamp (>5 min) MUST be rejected even with valid signature (401)
        const stalePayload = { ...webhookPayload, timestamp: nowSec - 600 };
        await request(app.getHttpServer())
            .post('/api/v1/billing/webhook')
            .set('x-sawit-signature', signBillingWebhook(stalePayload, process.env.BILLING_WEBHOOK_SECRET))
            .send(stalePayload)
            .expect(401);

        // Valid HMAC-signed paid webhook upgrades workspace to 'pro'
        const validSig = signBillingWebhook(webhookPayload, process.env.BILLING_WEBHOOK_SECRET);
        const hookOk = await request(app.getHttpServer())
            .post('/api/v1/billing/webhook')
            .set('x-sawit-signature', validSig)
            .send(webhookPayload)
            .expect(200);
        expect(hookOk.body.planTier).toBe('pro');
        expect(hookOk.body.idempotentReplay).toBe(false);

        // Replaying the same webhook eventId is idempotent (no duplicate processing)
        const hookReplay = await request(app.getHttpServer())
            .post('/api/v1/billing/webhook')
            .set('x-sawit-signature', validSig)
            .send(webhookPayload)
            .expect(200);
        expect(hookReplay.body.idempotentReplay).toBe(true);

        // 4th estate now succeeds under 'pro' plan!
        await request(app.getHttpServer())
            .post('/api/v1/estates')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({ name: 'Kebun 4 Pro', areaHectares: 5 })
            .expect(201);
    });

    it('supports custom farmer transaction categories via API and offline Delta Sync while protecting system defaults', async () => {
        const user = await registerUser('custom-cat@sawit.test', 'Petani Kategori');

        // Create custom category via API
        const createdCat = await request(app.getHttpServer())
            .post('/api/v1/transactions/categories')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .send({
                type: 'expense',
                groupName: 'Kategori Pribadi',
                name: 'Sewa Alat Berat Parit',
            })
            .expect(201);
        expect(createdCat.body.data.slug).toBe('sewa-alat-berat-parit');
        expect(createdCat.body.data.isSystemDefault).toBe(false);

        // Record transaction using the custom category
        await request(app.getHttpServer())
            .post('/api/v1/transactions')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .send({
                type: 'expense',
                categorySlug: 'sewa-alat-berat-parit',
                amountIdr: 1750000,
                transactionDate: '2026-12-23',
                description: 'Gali parit blok B',
            })
            .expect(201);

        // Offline Delta Sync push of another custom category + transaction using it in the same batch
        const offlineCatUuid = generateUuid();
        const offlineTxUuid = generateUuid();
        const pushRes = await request(app.getHttpServer())
            .post('/api/v1/sync/push')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .send({
                categories: [
                    {
                        clientUuid: offlineCatUuid,
                        type: 'income',
                        groupName: 'Pendapatan Tambahan',
                        name: 'Jual Pelepah Kering',
                        slug: 'jual-pelepah-kering',
                    },
                ],
                transactions: [
                    {
                        clientUuid: offlineTxUuid,
                        type: 'income',
                        categorySlug: 'jual-pelepah-kering',
                        amountIdr: 350000,
                        transactionDate: '2026-12-23',
                    },
                ],
            })
            .expect(200);
        expect(pushRes.body.accepted.categories).toContain(offlineCatUuid);
        expect(pushRes.body.accepted.transactions).toContain(offlineTxUuid);

        // System default category cannot be deleted (400), custom category can be deleted (200)
        const listRes = await request(app.getHttpServer())
            .get('/api/v1/transactions')
            .set('Authorization', `Bearer ${user.accessToken}`)
            .expect(200);
        const systemDefault = listRes.body.categories.find(
            (c: { isSystemDefault: boolean }) => c.isSystemDefault,
        );
        await request(app.getHttpServer())
            .delete(`/api/v1/transactions/categories/${systemDefault.clientUuid}`)
            .set('Authorization', `Bearer ${user.accessToken}`)
            .expect(400);

        await request(app.getHttpServer())
            .delete(`/api/v1/transactions/categories/${createdCat.body.data.clientUuid}`)
            .set('Authorization', `Bearer ${user.accessToken}`)
            .expect(200);
    });

    it('edits harvest records atomically (recalculating linked ledger & price ref) and manual transactions via REST & Delta Sync with tenant/RBAC isolation', async () => {
        const userA = await registerUser('edit-a@sawit.test', 'Petani Edit A');
        const userB = await registerUser('edit-b@sawit.test', 'Petani Edit B');

        const estatesA = await request(app.getHttpServer())
            .get('/api/v1/estates')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);
        const estate1Uuid = estatesA.body.data[0].clientUuid as string;

        const estate2Res = await request(app.getHttpServer())
            .post('/api/v1/estates')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({ name: 'Blok B Utara', areaHectares: 4 })
            .expect(201);
        const estate2Uuid = estate2Res.body.data.clientUuid as string;

        // 1. Create harvest with typo price 315000/kg instead of 3150/kg
        const createdHarvest = await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                idempotencyKey: generateUuid(),
                estateUuid: estate1Uuid,
                harvestDate: '2026-12-29',
                grossWeightKg: 100,
                sortationPercent: 3,
                pricePerKg: 315000,
                laborMode: 'per_kg',
                laborRate: 200,
                langsirMode: 'per_kg',
                langsirRate: 50,
                transportMode: 'per_kg',
                transportRate: 100,
                otherDeductionIdr: 0,
            })
            .expect(201);
        const harvestUuid = createdHarvest.body.data.clientUuid as string;
        expect(createdHarvest.body.data.netWeightKg).toBe(97);
        expect(createdHarvest.body.data.grossRevenueIdr).toBe(30555000);

        // Find linked transaction and verify direct PUT /transactions/:uuid is rejected (400)
        const txListBefore = await request(app.getHttpServer())
            .get('/api/v1/transactions')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);
        const linkedIncomeTx = txListBefore.body.data.find(
            (t: { harvestUuid: string | null; type: string }) => t.harvestUuid === harvestUuid && t.type === 'income',
        );
        expect(linkedIncomeTx).toBeDefined();

        await request(app.getHttpServer())
            .put(`/api/v1/transactions/${linkedIncomeTx.clientUuid}`)
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                estateUuid: estate1Uuid,
                categorySlug: 'penjualan-tbs',
                type: 'income',
                amountIdr: 305550,
                transactionDate: '2026-12-29',
            })
            .expect(400);

        // Cross-tenant PUT on harvest rejected (404)
        await request(app.getHttpServer())
            .put(`/api/v1/harvests/${harvestUuid}`)
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .send({
                harvestDate: '2026-12-29',
                grossWeightKg: 100,
                pricePerKg: 3150,
            })
            .expect(404);

        // 2. Fix harvest via PUT: price 3150, langsirRate -> 0 (soft-deleted), otherDeduction -> 15000 (created), estate -> estate2
        const editedHarvest = await request(app.getHttpServer())
            .put(`/api/v1/harvests/${harvestUuid}`)
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                estateUuid: estate2Uuid,
                harvestDate: '2026-12-28',
                grossWeightKg: 100,
                sortationPercent: 3,
                pricePerKg: 3150,
                laborMode: 'per_kg',
                laborRate: 200,
                langsirMode: 'per_kg',
                langsirRate: 0,
                transportMode: 'per_kg',
                transportRate: 100,
                otherDeductionIdr: 15000,
                buyerRamName: 'RAM Berkah Jaya',
                notes: 'Koreksi harga TBS',
                grossRevenueIdr: 999999999,
            })
            .expect(200);

        expect(editedHarvest.body.data.estateUuid).toBe(estate2Uuid);
        expect(editedHarvest.body.data.harvestDate).toBe('2026-12-28');
        expect(editedHarvest.body.data.pricePerKgSnapshot).toBe(3150);
        expect(editedHarvest.body.data.grossRevenueIdr).toBe(305550);
        expect(editedHarvest.body.data.harvestLaborIdr).toBe(19400);
        expect(editedHarvest.body.data.langsirIdr).toBe(0);
        expect(editedHarvest.body.data.transportIdr).toBe(9700);
        expect(editedHarvest.body.data.otherDeductionIdr).toBe(15000);
        expect(editedHarvest.body.data.netRevenueIdr).toBe(261450);

        // Verify linked ledger rows reflect the update atomically (langsir soft-deleted, potongan-lain created, income updated)
        const txListAfter = await request(app.getHttpServer())
            .get('/api/v1/transactions')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);
        const linkedAfter = txListAfter.body.data.filter(
            (t: { harvestUuid: string | null }) => t.harvestUuid === harvestUuid,
        );
        expect(linkedAfter).toHaveLength(4);
        const updatedIncome = linkedAfter.find((t: { categorySlug: string }) => t.categorySlug === 'penjualan-tbs');
        expect(updatedIncome.amountIdr).toBe(305550);
        expect(updatedIncome.estateUuid).toBe(estate2Uuid);
        expect(updatedIncome.transactionDate).toBe('2026-12-28');
        expect(linkedAfter.some((t: { categorySlug: string }) => t.categorySlug === 'ongkos-langsir')).toBe(false);
        const createdOther = linkedAfter.find((t: { categorySlug: string }) => t.categorySlug === 'potongan-lain-panen');
        expect(createdOther?.amountIdr).toBe(15000);

        const audits = await prisma.auditLog.findMany({ where: { workspaceId: userA.workspace.id } });
        expect(audits.some((a) => a.action === 'harvest.updated')).toBe(true);

        // 3. Create & edit manual transaction via PUT (including changing type, category, estate, amount, date, description)
        const manualTxRes = await request(app.getHttpServer())
            .post('/api/v1/transactions')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                estateUuid: estate1Uuid,
                categorySlug: 'pupuk',
                type: 'expense',
                amountIdr: 500000,
                transactionDate: '2026-12-20',
                description: 'Salah input nominal',
            })
            .expect(201);
        const manualTxUuid = manualTxRes.body.data.clientUuid as string;

        // Cross-tenant PUT on transaction rejected (404)
        await request(app.getHttpServer())
            .put(`/api/v1/transactions/${manualTxUuid}`)
            .set('Authorization', `Bearer ${userB.accessToken}`)
            .send({
                categorySlug: 'pupuk',
                type: 'expense',
                amountIdr: 1000,
                transactionDate: '2026-12-20',
            })
            .expect(404);

        const editedTxRes = await request(app.getHttpServer())
            .put(`/api/v1/transactions/${manualTxUuid}`)
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                estateUuid: estate2Uuid,
                categorySlug: 'penjualan-brondolan',
                type: 'income',
                amountIdr: 750000,
                transactionDate: '2026-12-21',
                description: 'Koreksi jadi jual brondolan',
            })
            .expect(200);
        expect(editedTxRes.body.data.type).toBe('income');
        expect(editedTxRes.body.data.categorySlug).toBe('penjualan-brondolan');
        expect(editedTxRes.body.data.estateUuid).toBe(estate2Uuid);
        expect(editedTxRes.body.data.amountIdr).toBe(750000);
        expect(editedTxRes.body.data.transactionDate).toBe('2026-12-21');
        expect(editedTxRes.body.data.description).toBe('Koreksi jadi jual brondolan');

        // 4. Offline Delta Sync push updates existing harvest & existing manual transaction (including category/type/estate)
        const pullBeforeSyncEdit = await request(app.getHttpServer())
            .get('/api/v1/sync/pull')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);
        const syncCursor = pullBeforeSyncEdit.body.serverTimestamp as string;

        await new Promise((r) => setTimeout(r, 20));
        await request(app.getHttpServer())
            .post('/api/v1/sync/push')
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .send({
                harvests: [
                    {
                        clientUuid: harvestUuid,
                        idempotencyKey: createdHarvest.body.data.idempotencyKey,
                        estateUuid: estate1Uuid,
                        harvestDate: '2026-12-27',
                        grossWeightKg: 200,
                        sortationPercent: 0,
                        pricePerKg: 3200,
                        laborMode: 'per_kg',
                        laborRate: 200,
                        langsirMode: 'per_kg',
                        langsirRate: 0,
                        transportMode: 'per_kg',
                        transportRate: 0,
                        otherDeductionIdr: 0,
                    },
                ],
                transactions: [
                    {
                        clientUuid: manualTxUuid,
                        estateUuid: estate1Uuid,
                        categorySlug: 'bbm-operasional',
                        type: 'expense',
                        amountIdr: 225000,
                        transactionDate: '2026-12-22',
                        description: 'Edit offline via sync',
                    },
                ],
            })
            .expect(200);

        const pullAfterSyncEdit = await request(app.getHttpServer())
            .get(`/api/v1/sync/pull?since=${encodeURIComponent(syncCursor)}`)
            .set('Authorization', `Bearer ${userA.accessToken}`)
            .expect(200);

        const pulledHarvest = pullAfterSyncEdit.body.harvests.find(
            (h: { clientUuid: string }) => h.clientUuid === harvestUuid,
        );
        expect(pulledHarvest).toBeDefined();
        expect(pulledHarvest.netWeightKg).toBe(200);
        expect(pulledHarvest.grossRevenueIdr).toBe(640000);
        expect(pulledHarvest.netRevenueIdr).toBe(600000);

        const pulledManualTx = pullAfterSyncEdit.body.transactions.find(
            (t: { clientUuid: string }) => t.clientUuid === manualTxUuid,
        );
        expect(pulledManualTx).toBeDefined();
        expect(pulledManualTx.type).toBe('expense');
        expect(pulledManualTx.categorySlug).toBe('bbm-operasional');
        expect(pulledManualTx.estateUuid).toBe(estate1Uuid);
        expect(pulledManualTx.amountIdr).toBe(225000);
        expect(pulledManualTx.description).toBe('Edit offline via sync');

        // Linked transport & other-deduction transactions must now carry deletedAt tombstones in delta pull
        const deletedTransport = pullAfterSyncEdit.body.transactions.find(
            (t: { harvestUuid: string | null; categorySlug: string }) =>
                t.harvestUuid === harvestUuid && t.categorySlug === 'muat-angkut',
        );
        expect(deletedTransport?.deletedAt).not.toBeNull();
    });

    it('updates profile without workspaceName preserving role, changes password revoking refresh tokens, soft-deletes harvest price ref, and enforces sync RBAC', async () => {
        const owner = await registerUser('owner-reg@example.com', 'Pemilik Regresi');

        // 1. Update profile without workspaceName (matches SettingsPage payload)
        const profileRes = await request(app.getHttpServer())
            .put('/api/v1/settings/profile')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({
                name: 'Pemilik Diperbarui',
                phone: '081234567890',
                defaultRegion: 'Jambi',
            })
            .expect(200);

        expect(profileRes.body.user.name).toBe('Pemilik Diperbarui');
        expect(profileRes.body.workspace.defaultRegion).toBe('Jambi');
        expect(profileRes.body.workspace.role).toBe('owner');

        // 2. Change password: reject wrong current password, accept valid, revoke old refresh token
        const loginBefore = await request(app.getHttpServer())
            .post('/api/v1/auth/login')
            .send({ email: 'owner-reg@example.com', password: 'SawitPassword123!' })
            .expect(200);
        const oldRefreshToken = loginBefore.body.refreshToken as string;

        await request(app.getHttpServer())
            .put('/api/v1/settings/password')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({ currentPassword: 'WrongPassword!', newPassword: 'NewSawitPassword456!' })
            .expect(400);

        await request(app.getHttpServer())
            .put('/api/v1/settings/password')
            .set('Authorization', `Bearer ${owner.accessToken}`)
            .send({ currentPassword: 'SawitPassword123!', newPassword: 'NewSawitPassword456!' })
            .expect(200);

        await request(app.getHttpServer())
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: oldRefreshToken })
            .expect(401);

        const loginAfter = await request(app.getHttpServer())
            .post('/api/v1/auth/login')
            .send({ email: 'owner-reg@example.com', password: 'NewSawitPassword456!' })
            .expect(200);
        const ownerToken = loginAfter.body.accessToken as string;

        // 3. REST DELETE /harvests/:clientUuid must also soft-delete linked tbsPriceReference
        const harvestUuid = generateUuid();
        await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                clientUuid: harvestUuid,
                idempotencyKey: `idem-${harvestUuid}`,
                harvestDate: '2026-12-28',
                grossWeightKg: 1000,
                tareWeightKg: 0,
                sortationPercent: 0,
                pricePerKg: 3200,
                laborMode: 'flat',
                laborRate: 200000,
            })
            .expect(201);

        const priceBeforeDelete = await prisma.tbsPriceReference.findFirst({
            where: { workspaceId: owner.workspace.id, clientUuid: harvestUuid },
        });
        expect(priceBeforeDelete?.deletedAt).toBeNull();

        await request(app.getHttpServer())
            .delete(`/api/v1/harvests/${harvestUuid}`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .expect(200);

        const priceAfterDelete = await prisma.tbsPriceReference.findFirst({
            where: { workspaceId: owner.workspace.id, clientUuid: harvestUuid },
        });
        expect(priceAfterDelete?.deletedAt).not.toBeNull();

        // 4. Sync push RBAC: foreman cannot soft-delete estates, harvests, or system categories
        await prisma.workspace.update({
            where: { id: owner.workspace.id },
            data: { planTier: 'pro' },
        });
        await request(app.getHttpServer())
            .post('/api/v1/members')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                name: 'Mandor Sync',
                email: 'mandor-sync@example.com',
                password: 'MandorPassword123!',
                role: 'foreman',
            })
            .expect(201);

        const foremanLogin = await request(app.getHttpServer())
            .post('/api/v1/auth/login')
            .send({ email: 'mandor-sync@example.com', password: 'MandorPassword123!' })
            .expect(200);
        const foremanToken = foremanLogin.body.accessToken as string;

        const defaultEstate = await prisma.estate.findFirstOrThrow({
            where: { workspaceId: owner.workspace.id, deletedAt: null },
        });
        const systemCat = await prisma.transactionCategory.findFirstOrThrow({
            where: { workspaceId: owner.workspace.id, isSystemDefault: true, deletedAt: null },
        });
        const activeHarvestUuid = generateUuid();
        await request(app.getHttpServer())
            .post('/api/v1/harvests')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                clientUuid: activeHarvestUuid,
                idempotencyKey: `idem-${activeHarvestUuid}`,
                harvestDate: '2026-12-29',
                grossWeightKg: 500,
                tareWeightKg: 0,
                sortationPercent: 0,
                pricePerKg: 3100,
            })
            .expect(201);

        const deleteIso = new Date().toISOString();
        const foremanPush = await request(app.getHttpServer())
            .post('/api/v1/sync/push')
            .set('Authorization', `Bearer ${foremanToken}`)
            .send({
                estates: [
                    {
                        clientUuid: defaultEstate.clientUuid,
                        name: defaultEstate.name,
                        areaHectares: 2,
                        deletedAt: deleteIso,
                    },
                ],
                categories: [
                    {
                        clientUuid: systemCat.clientUuid,
                        type: systemCat.type,
                        groupName: systemCat.groupName,
                        name: systemCat.name,
                        slug: systemCat.slug,
                        deletedAt: deleteIso,
                    },
                ],
                harvests: [
                    {
                        clientUuid: activeHarvestUuid,
                        idempotencyKey: `idem-${activeHarvestUuid}`,
                        harvestDate: '2026-12-29',
                        grossWeightKg: 500,
                        pricePerKg: 3100,
                        deletedAt: deleteIso,
                    },
                ],
            })
            .expect(200);

        expect(foremanPush.body.accepted.estates).toEqual([]);
        expect(foremanPush.body.accepted.categories).toEqual([]);
        expect(foremanPush.body.accepted.harvests).toEqual([]);

        const estateStillAlive = await prisma.estate.findUniqueOrThrow({ where: { id: defaultEstate.id } });
        const catStillAlive = await prisma.transactionCategory.findUniqueOrThrow({ where: { id: systemCat.id } });
        const harvestStillAlive = await prisma.harvestRecord.findFirstOrThrow({
            where: { workspaceId: owner.workspace.id, clientUuid: activeHarvestUuid },
        });
        expect(estateStillAlive.deletedAt).toBeNull();
        expect(catStillAlive.deletedAt).toBeNull();
        expect(harvestStillAlive.deletedAt).toBeNull();
    });
});
