import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import {
    type SyncPullResponseDto,
    type SyncPushPayload,
    type SyncPushResponseDto,
    syncPushSchema,
} from '@sawit/shared';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import {
    serializeCategory,
    serializeEstate,
    serializeHarvest,
    serializePriceReference,
    serializeTransaction,
} from '../common/serializers';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { HarvestRecorderService } from '../harvests/harvest-recorder.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('sync')
@UseGuards(JwtAuthGuard)
export class SyncController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly harvestRecorder: HarvestRecorderService,
    ) {}

    @Post('push')
    @HttpCode(200)
    async push(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(syncPushSchema)) payload: SyncPushPayload,
    ): Promise<SyncPushResponseDto> {
        const accepted: SyncPushResponseDto['accepted'] = {
            estates: [],
            categories: [],
            harvests: [],
            transactions: [],
            priceReferences: [],
        };

        await this.prisma.$transaction(async (tx) => {
            // 1. Estates first (parent foreign key for harvests & transactions)
            for (const est of payload.estates) {
                const deletedAt = est.deletedAt ? new Date(est.deletedAt) : null;
                if (auth.role === 'foreman') continue;
                if (deletedAt && auth.role !== 'owner') continue;

                // If a guest user pushes their local default "Kebun Utama", adopt the untouched
                // auto-provisioned server "Kebun Utama" so there are zero duplicate default estates.
                if (!deletedAt && est.name.trim().toLowerCase() === 'kebun utama') {
                    const alreadyMatched = await tx.estate.findUnique({
                        where: {
                            workspaceId_clientUuid: {
                                workspaceId: auth.workspace.id,
                                clientUuid: est.clientUuid,
                            },
                        },
                    });
                    if (!alreadyMatched) {
                        const untouchedDefault = await tx.estate.findFirst({
                            where: {
                                workspaceId: auth.workspace.id,
                                name: 'Kebun Utama',
                                deletedAt: null,
                                harvestRecords: { none: {} },
                                transactions: { none: {} },
                            },
                        });
                        if (untouchedDefault) {
                            await tx.estate.update({
                                where: { id: untouchedDefault.id },
                                data: {
                                    clientUuid: est.clientUuid,
                                    areaHectares: est.areaHectares,
                                    treeCount: est.treeCount ?? null,
                                    plantingYear: est.plantingYear ?? null,
                                    locationLabel: est.locationLabel?.trim() || null,
                                    isActive: est.isActive ?? true,
                                },
                            });
                            accepted.estates.push(est.clientUuid);
                            continue;
                        }
                    }
                }

                await tx.estate.upsert({
                    where: {
                        workspaceId_clientUuid: {
                            workspaceId: auth.workspace.id,
                            clientUuid: est.clientUuid,
                        },
                    },
                    update: {
                        name: est.name,
                        areaHectares: est.areaHectares,
                        treeCount: est.treeCount ?? null,
                        plantingYear: est.plantingYear ?? null,
                        locationLabel: est.locationLabel?.trim() || null,
                        isActive: deletedAt ? false : (est.isActive ?? true),
                        deletedAt,
                    },
                    create: {
                        workspaceId: auth.workspace.id,
                        clientUuid: est.clientUuid,
                        name: est.name,
                        areaHectares: est.areaHectares,
                        treeCount: est.treeCount ?? null,
                        plantingYear: est.plantingYear ?? null,
                        locationLabel: est.locationLabel?.trim() || null,
                        isActive: deletedAt ? false : (est.isActive ?? true),
                        deletedAt,
                    },
                });
                accepted.estates.push(est.clientUuid);
            }

            // 1.5 Custom Categories (must run before transactions so custom category slugs resolve)
            for (const cat of payload.categories) {
                const deletedAt = cat.deletedAt ? new Date(cat.deletedAt) : null;
                if (deletedAt && auth.role === 'foreman') continue;
                if (!deletedAt && auth.role === 'foreman' && cat.type === 'income') continue;
                const existingCat = await tx.transactionCategory.findFirst({
                    where: {
                        workspaceId: auth.workspace.id,
                        OR: [{ clientUuid: cat.clientUuid }, { type: cat.type, slug: cat.slug }],
                    },
                });
                if (existingCat) {
                    if (deletedAt && existingCat.isSystemDefault) {
                        continue;
                    }
                    await tx.transactionCategory.update({
                        where: { id: existingCat.id },
                        data: {
                            name: cat.name,
                            groupName: cat.groupName || 'Kategori Pribadi',
                            deletedAt,
                        },
                    });
                    accepted.categories?.push(cat.clientUuid);
                    continue;
                }
                if (!deletedAt) {
                    await tx.transactionCategory.create({
                        data: {
                            workspaceId: auth.workspace.id,
                            clientUuid: cat.clientUuid,
                            type: cat.type,
                            groupName: cat.groupName || 'Kategori Pribadi',
                            name: cat.name,
                            slug: cat.slug,
                            isSystemDefault: false,
                        },
                    });
                }
                accepted.categories?.push(cat.clientUuid);
            }

            // 2. Harvests (recalculated authoritatively on server via @sawit/shared)
            for (const h of payload.harvests) {
                if (h.deletedAt) {
                    if (auth.role === 'foreman') continue;
                    const existing = await tx.harvestRecord.findFirst({
                        where: { workspaceId: auth.workspace.id, clientUuid: h.clientUuid },
                    });
                    if (existing) {
                        const delDate = new Date(h.deletedAt);
                        await tx.transaction.updateMany({
                            where: { workspaceId: auth.workspace.id, harvestRecordId: existing.id },
                            data: { deletedAt: delDate },
                        });
                        await tx.tbsPriceReference.updateMany({
                            where: { workspaceId: auth.workspace.id, clientUuid: existing.clientUuid },
                            data: { deletedAt: delDate },
                        });
                        await tx.harvestRecord.update({
                            where: { id: existing.id },
                            data: { deletedAt: delDate },
                        });
                    }
                    accepted.harvests.push(h.clientUuid);
                    continue;
                }

                await this.harvestRecorder.upsertFromSyncInTx(tx, auth.workspace, auth.user, h);
                accepted.harvests.push(h.clientUuid);
            }

            // 3. Manual Transactions (or soft-delete tombstones)
            const categories = await tx.transactionCategory.findMany({
                where: { workspaceId: auth.workspace.id },
            });
            const catByKey = new Map(categories.map((c) => [`${c.type}:${c.slug}`, c]));

            for (const t of payload.transactions) {
                // Skip auto-generated harvest ledger items pushed by client if harvest already synced them
                if (t.harvestUuid && !t.deletedAt) {
                    const existingHarvestTx = await tx.transaction.findFirst({
                        where: { workspaceId: auth.workspace.id, clientUuid: t.clientUuid },
                    });
                    if (existingHarvestTx) {
                        accepted.transactions.push(t.clientUuid);
                        continue;
                    }
                }

                const deletedAt = t.deletedAt ? new Date(t.deletedAt) : null;
                const existingTx = await tx.transaction.findFirst({
                    where: { workspaceId: auth.workspace.id, clientUuid: t.clientUuid },
                });

                if (existingTx) {
                    if (existingTx.harvestRecordId !== null && !deletedAt) {
                        accepted.transactions.push(t.clientUuid);
                        continue;
                    }
                    if (deletedAt && auth.role === 'foreman') {
                        continue;
                    }
                    if (auth.role === 'foreman' && (existingTx.type === 'income' || t.type === 'income')) {
                        continue;
                    }
                    const nextCategory = catByKey.get(`${t.type}:${t.categorySlug}`);
                    let nextEstateId: number | null = null;
                    if (t.estateUuid) {
                        const est = await tx.estate.findFirst({
                            where: { workspaceId: auth.workspace.id, clientUuid: t.estateUuid, deletedAt: null },
                        });
                        nextEstateId = est?.id ?? null;
                    }
                    await tx.transaction.update({
                        where: { id: existingTx.id },
                        data: {
                            estateId: nextEstateId,
                            ...(nextCategory ? { categoryId: nextCategory.id, type: t.type } : {}),
                            amountIdr: BigInt(t.amountIdr),
                            transactionDate: t.transactionDate,
                            description: t.description?.trim() || null,
                            deletedAt,
                        },
                    });
                    accepted.transactions.push(t.clientUuid);
                    continue;
                }

                if (deletedAt) {
                    accepted.transactions.push(t.clientUuid);
                    continue;
                }

                if (auth.role === 'foreman' && t.type === 'income') {
                    continue;
                }

                const category = catByKey.get(`${t.type}:${t.categorySlug}`);
                if (!category) continue;

                let estateId: number | null = null;
                if (t.estateUuid) {
                    const est = await tx.estate.findFirst({
                        where: { workspaceId: auth.workspace.id, clientUuid: t.estateUuid, deletedAt: null },
                    });
                    estateId = est?.id ?? null;
                }

                await tx.transaction.create({
                    data: {
                        workspaceId: auth.workspace.id,
                        estateId,
                        categoryId: category.id,
                        recordedByUserId: auth.user.id,
                        clientUuid: t.clientUuid,
                        idempotencyKey: t.idempotencyKey || null,
                        type: t.type,
                        amountIdr: BigInt(t.amountIdr),
                        transactionDate: t.transactionDate,
                        description: t.description?.trim() || null,
                    },
                });
                accepted.transactions.push(t.clientUuid);
            }

            // 4. Personal Price References
            for (const p of payload.priceReferences) {
                const deletedAt = p.deletedAt ? new Date(p.deletedAt) : null;
                const existingRef = await tx.tbsPriceReference.findFirst({
                    where: { workspaceId: auth.workspace.id, clientUuid: p.clientUuid },
                });

                if (existingRef) {
                    await tx.tbsPriceReference.update({
                        where: { id: existingRef.id },
                        data: {
                            province: p.province,
                            pricePerKg: BigInt(p.pricePerKg),
                            effectiveDate: p.effectiveDate,
                            buyerName: p.buyerName,
                            notes: p.notes?.trim() || null,
                            deletedAt,
                        },
                    });
                } else if (!deletedAt) {
                    await tx.tbsPriceReference.create({
                        data: {
                            workspaceId: auth.workspace.id,
                            clientUuid: p.clientUuid,
                            province: p.province,
                            regency: p.regency?.trim() || null,
                            buyerName: p.buyerName,
                            treeAgeYears: p.treeAgeYears ?? null,
                            pricePerKg: BigInt(p.pricePerKg),
                            effectiveDate: p.effectiveDate,
                            notes: p.notes?.trim() || null,
                        },
                    });
                }
                accepted.priceReferences.push(p.clientUuid);
            }
        });

        return {
            serverTimestamp: new Date().toISOString(),
            accepted,
        };
    }

    @Get('pull')
    async pull(
        @CurrentAuth() auth: AuthContextPayload,
        @Query('since') since?: string,
    ): Promise<SyncPullResponseDto> {
        const sinceDate = since ? new Date(since) : null;
        const hasValidSince = sinceDate !== null && !Number.isNaN(sinceDate.getTime());
        const updatedFilter = hasValidSince ? { updatedAt: { gt: sinceDate } } : {};

        const [estates, categories, harvests, transactions, priceReferences] = await Promise.all([
            this.prisma.estate.findMany({
                where: { workspaceId: auth.workspace.id, ...updatedFilter },
                orderBy: { updatedAt: 'asc' },
            }),
            this.prisma.transactionCategory.findMany({
                where: { workspaceId: auth.workspace.id, ...updatedFilter },
                orderBy: { id: 'asc' },
            }),
            this.prisma.harvestRecord.findMany({
                where: { workspaceId: auth.workspace.id, ...updatedFilter },
                include: { estate: { select: { clientUuid: true } } },
                orderBy: { updatedAt: 'asc' },
            }),
            this.prisma.transaction.findMany({
                where: { workspaceId: auth.workspace.id, ...updatedFilter },
                include: {
                    estate: { select: { clientUuid: true } },
                    harvestRecord: { select: { clientUuid: true } },
                    category: { select: { slug: true } },
                },
                orderBy: { updatedAt: 'asc' },
            }),
            this.prisma.tbsPriceReference.findMany({
                where: {
                    OR: [{ workspaceId: auth.workspace.id }, { workspaceId: null }],
                    ...updatedFilter,
                },
                orderBy: { updatedAt: 'asc' },
            }),
        ]);

        return {
            serverTimestamp: new Date().toISOString(),
            estates: estates.map(serializeEstate),
            categories: categories.map(serializeCategory),
            harvests: harvests.map(serializeHarvest),
            transactions: transactions.map(serializeTransaction),
            priceReferences: priceReferences.map(serializePriceReference),
        };
    }
}
