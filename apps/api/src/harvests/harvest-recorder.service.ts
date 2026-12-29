import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { HarvestRecord, Prisma, User, Workspace } from '@prisma/client';
import {
    calculateTbsHarvest,
    formatIdr,
    formatNumberId,
    generateUuid,
    type HarvestInput,
    type TbsCalculationResult,
} from '@sawit/shared';
import { AuditLoggerService } from '../common/audit-logger.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HarvestRecorderService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    async record(workspace: Workspace, user: User, input: HarvestInput) {
        const result = await this.prisma.$transaction(async (tx) => {
            return this.recordInTx(tx, workspace, user, input);
        });

        await this.auditLogger.log({
            action: 'harvest.recorded',
            actorUserId: user.id,
            workspaceId: workspace.id,
            resourceType: 'harvest_record',
            resourceId: result.id,
            metadata: {
                clientUuid: result.clientUuid,
                netWeightKg: Number(result.netWeightKg),
                pricePerKg: Number(result.pricePerKgSnapshot),
                netRevenueIdr: Number(result.netRevenueIdr),
            },
        });

        return result;
    }

    async update(
        workspace: Workspace,
        user: User,
        clientUuid: string,
        input: HarvestInput,
        ipAddress: string | null = null,
    ) {
        const { previous, updated } = await this.prisma.$transaction(async (tx) => {
            const existing = await tx.harvestRecord.findFirst({
                where: {
                    workspaceId: workspace.id,
                    clientUuid,
                    deletedAt: null,
                },
                include: { estate: { select: { clientUuid: true } } },
            });
            if (!existing) {
                throw new NotFoundException('Catatan panen tidak ditemukan.');
            }
            const next = await this.updateInTx(tx, workspace, user, existing, input);
            return { previous: existing, updated: next };
        });

        await this.auditLogger.log({
            action: 'harvest.updated',
            actorUserId: user.id,
            workspaceId: workspace.id,
            resourceType: 'harvest_record',
            resourceId: updated.id,
            metadata: {
                clientUuid: updated.clientUuid,
                previousNetWeightKg: Number(previous.netWeightKg),
                previousPricePerKg: Number(previous.pricePerKgSnapshot),
                previousNetRevenueIdr: Number(previous.netRevenueIdr),
                netWeightKg: Number(updated.netWeightKg),
                pricePerKg: Number(updated.pricePerKgSnapshot),
                netRevenueIdr: Number(updated.netRevenueIdr),
            },
            ipAddress,
        });

        return updated;
    }

    async upsertFromSyncInTx(
        tx: Prisma.TransactionClient,
        workspace: Workspace,
        user: User,
        input: HarvestInput,
    ) {
        const clientUuid = input.clientUuid || generateUuid();
        const idempotencyKey = input.idempotencyKey || clientUuid;

        const existing = await tx.harvestRecord.findFirst({
            where: {
                workspaceId: workspace.id,
                OR: [{ clientUuid }, { idempotencyKey }],
            },
            include: { estate: { select: { clientUuid: true } } },
        });
        if (existing) {
            return this.updateInTx(tx, workspace, user, existing, input);
        }

        return this.recordInTx(tx, workspace, user, input);
    }

    private async resolveEstateId(
        tx: Prisma.TransactionClient,
        workspaceId: number,
        estateUuid?: string | null,
    ): Promise<number | null> {
        if (!estateUuid) return null;
        const estate = await tx.estate.findFirst({
            where: {
                workspaceId,
                clientUuid: estateUuid,
                deletedAt: null,
            },
        });
        if (!estate) {
            throw new BadRequestException({
                message: 'Kebun tidak valid atau bukan milik workspace Anda.',
                errors: { estateUuid: 'Kebun tidak ditemukan di workspace Anda.' },
            });
        }
        return estate.id;
    }

    private computeHarvest(input: HarvestInput): TbsCalculationResult {
        // Server-side authoritative exact calculation via @sawit/shared (decimal.js)
        return calculateTbsHarvest({
            grossWeightKg: input.grossWeightKg,
            tareWeightKg: input.tareWeightKg ?? 0,
            sortationPercent: input.sortationPercent ?? 0,
            pricePerKg: input.pricePerKg,
            bunchCount: input.bunchCount ?? null,
            laborMode: input.laborMode ?? 'per_kg',
            laborRate: input.laborRate ?? 0,
            langsirMode: input.langsirMode ?? 'per_kg',
            langsirRate: input.langsirRate ?? 0,
            transportMode: input.transportMode ?? 'per_kg',
            transportRate: input.transportRate ?? 0,
            otherDeductionIdr: input.otherDeductionIdr ?? 0,
        });
    }

    private async syncLinkedLedgerAndPriceInTx(
        tx: Prisma.TransactionClient,
        workspace: Workspace,
        user: User,
        harvest: HarvestRecord,
        calc: TbsCalculationResult,
        estateId: number | null,
        harvestDate: string,
        buyerRamName: string | null,
    ) {
        const categories = await tx.transactionCategory.findMany({
            where: { workspaceId: workspace.id, deletedAt: null },
        });
        const catBySlug = new Map(categories.map((c) => [c.slug, c]));

        const existingLinked = await tx.transaction.findMany({
            where: {
                workspaceId: workspace.id,
                harvestRecordId: harvest.id,
            },
            include: { category: { select: { slug: true } } },
        });

        const summaryLabel = `${formatNumberId(calc.netWeightKg, 2)} kg @ ${formatIdr(calc.pricePerKgSnapshot)}${
            buyerRamName ? ` (${buyerRamName})` : ''
        }`;

        const slots: Array<{
            idempotencyKey: string;
            type: 'income' | 'expense';
            slug: string;
            amount: number;
            description: string;
        }> = [
            {
                idempotencyKey: `${harvest.idempotencyKey}:income`,
                type: 'income',
                slug: 'penjualan-tbs',
                amount: calc.grossRevenueIdr,
                description: `Panen TBS: ${summaryLabel}`,
            },
            {
                idempotencyKey: `${harvest.idempotencyKey}:upah-panen`,
                type: 'expense',
                slug: 'upah-panen',
                amount: calc.harvestLaborIdr,
                description: `Upah Panen TBS (${summaryLabel})`,
            },
            {
                idempotencyKey: `${harvest.idempotencyKey}:ongkos-langsir`,
                type: 'expense',
                slug: 'ongkos-langsir',
                amount: calc.langsirIdr,
                description: `Ongkos Langsir Panen (${summaryLabel})`,
            },
            {
                idempotencyKey: `${harvest.idempotencyKey}:muat-angkut`,
                type: 'expense',
                slug: 'muat-angkut',
                amount: calc.transportIdr,
                description: `Ongkos Muat & Angkut Panen (${summaryLabel})`,
            },
            {
                idempotencyKey: `${harvest.idempotencyKey}:potongan-lain-panen`,
                type: 'expense',
                slug: 'potongan-lain-panen',
                amount: calc.otherDeductionIdr,
                description: `Potongan Lain / Kasbon Panen (${summaryLabel})`,
            },
        ];

        const now = new Date();
        for (const slot of slots) {
            const cat = catBySlug.get(slot.slug);
            const matched =
                existingLinked.find((t) => t.idempotencyKey === slot.idempotencyKey) ??
                existingLinked.find((t) => t.category.slug === slot.slug && t.type === slot.type);

            if (slot.amount > 0 && cat) {
                if (matched) {
                    await tx.transaction.update({
                        where: { id: matched.id },
                        data: {
                            estateId,
                            categoryId: cat.id,
                            type: slot.type,
                            amountIdr: BigInt(slot.amount),
                            transactionDate: harvestDate,
                            description: slot.description,
                            deletedAt: null,
                        },
                    });
                } else {
                    await tx.transaction.create({
                        data: {
                            workspaceId: workspace.id,
                            estateId,
                            harvestRecordId: harvest.id,
                            categoryId: cat.id,
                            recordedByUserId: user.id,
                            clientUuid: generateUuid(),
                            idempotencyKey: slot.idempotencyKey,
                            type: slot.type,
                            amountIdr: BigInt(slot.amount),
                            transactionDate: harvestDate,
                            description: slot.description,
                        },
                    });
                }
            } else if (matched && !matched.deletedAt) {
                await tx.transaction.update({
                    where: { id: matched.id },
                    data: { deletedAt: now },
                });
            }
        }

        const existingPriceRef = await tx.tbsPriceReference.findFirst({
            where: { workspaceId: workspace.id, clientUuid: harvest.clientUuid },
        });
        if (calc.pricePerKgSnapshot > 0) {
            if (existingPriceRef) {
                await tx.tbsPriceReference.update({
                    where: { id: existingPriceRef.id },
                    data: {
                        pricePerKg: BigInt(calc.pricePerKgSnapshot),
                        effectiveDate: harvestDate,
                        buyerName: buyerRamName || 'Harga Panen Pribadi',
                        notes: `Tercatat otomatis dari panen ${summaryLabel}`,
                        deletedAt: null,
                    },
                });
            } else {
                await tx.tbsPriceReference.create({
                    data: {
                        workspaceId: workspace.id,
                        clientUuid: harvest.clientUuid,
                        province: workspace.defaultRegion || 'Pribadi',
                        buyerName: buyerRamName || 'Harga Panen Pribadi',
                        pricePerKg: BigInt(calc.pricePerKgSnapshot),
                        effectiveDate: harvestDate,
                        notes: `Tercatat otomatis dari panen ${summaryLabel}`,
                    },
                });
            }
        } else if (existingPriceRef && !existingPriceRef.deletedAt) {
            await tx.tbsPriceReference.update({
                where: { id: existingPriceRef.id },
                data: { deletedAt: now },
            });
        }
    }

    async updateInTx(
        tx: Prisma.TransactionClient,
        workspace: Workspace,
        user: User,
        existing: HarvestRecord,
        input: HarvestInput,
    ) {
        const estateId = await this.resolveEstateId(tx, workspace.id, input.estateUuid);
        const calc = this.computeHarvest(input);
        const buyerRamName = input.buyerRamName?.trim() || null;
        const notes = input.notes?.trim() || null;

        const harvest = await tx.harvestRecord.update({
            where: { id: existing.id },
            data: {
                estateId,
                harvestDate: input.harvestDate,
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
                laborMode: input.laborMode ?? 'per_kg',
                laborRate: BigInt(input.laborRate ?? 0),
                langsirMode: input.langsirMode ?? 'per_kg',
                langsirRate: BigInt(input.langsirRate ?? 0),
                transportMode: input.transportMode ?? 'per_kg',
                transportRate: BigInt(input.transportRate ?? 0),
                buyerRamName,
                notes,
                deletedAt: null,
            },
            include: { estate: { select: { clientUuid: true } } },
        });

        await this.syncLinkedLedgerAndPriceInTx(
            tx,
            workspace,
            user,
            harvest,
            calc,
            estateId,
            input.harvestDate,
            buyerRamName,
        );

        return harvest;
    }

    async recordInTx(
        tx: Prisma.TransactionClient,
        workspace: Workspace,
        user: User,
        input: HarvestInput,
    ) {
        const clientUuid = input.clientUuid || generateUuid();
        const idempotencyKey = input.idempotencyKey || clientUuid;

        const existing = await tx.harvestRecord.findFirst({
            where: {
                workspaceId: workspace.id,
                OR: [{ idempotencyKey }, { clientUuid }],
            },
            include: { estate: { select: { clientUuid: true } } },
        });
        if (existing) {
            return existing;
        }

        const estateId = await this.resolveEstateId(tx, workspace.id, input.estateUuid);
        const calc = this.computeHarvest(input);

        const buyerRamName = input.buyerRamName?.trim() || null;
        const notes = input.notes?.trim() || null;

        const harvest = await tx.harvestRecord.create({
            data: {
                workspaceId: workspace.id,
                estateId,
                recordedByUserId: user.id,
                clientUuid,
                idempotencyKey,
                harvestDate: input.harvestDate,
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
                laborMode: input.laborMode ?? 'per_kg',
                laborRate: BigInt(input.laborRate ?? 0),
                langsirMode: input.langsirMode ?? 'per_kg',
                langsirRate: BigInt(input.langsirRate ?? 0),
                transportMode: input.transportMode ?? 'per_kg',
                transportRate: BigInt(input.transportRate ?? 0),
                buyerRamName,
                notes,
            },
            include: { estate: { select: { clientUuid: true } } },
        });

        await this.syncLinkedLedgerAndPriceInTx(
            tx,
            workspace,
            user,
            harvest,
            calc,
            estateId,
            input.harvestDate,
            buyerRamName,
        );

        return harvest;
    }
}
