import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, User, Workspace } from '@prisma/client';
import {
    calculateTbsHarvest,
    formatIdr,
    formatNumberId,
    generateUuid,
    type HarvestInput,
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

        let estateId: number | null = null;
        if (input.estateUuid) {
            const estate = await tx.estate.findFirst({
                where: {
                    workspaceId: workspace.id,
                    clientUuid: input.estateUuid,
                    deletedAt: null,
                },
            });
            if (!estate) {
                throw new BadRequestException({
                    message: 'Kebun tidak valid atau bukan milik workspace Anda.',
                    errors: { estateUuid: 'Kebun tidak ditemukan di workspace Anda.' },
                });
            }
            estateId = estate.id;
        }

        // Server-side authoritative exact calculation via @sawit/shared (decimal.js)
        const calc = calculateTbsHarvest({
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

        const categories = await tx.transactionCategory.findMany({
            where: { workspaceId: workspace.id, deletedAt: null },
        });
        const catBySlug = new Map(categories.map((c) => [c.slug, c]));

        const summaryLabel = `${formatNumberId(calc.netWeightKg, 2)} kg @ ${formatIdr(calc.pricePerKgSnapshot)}${
            buyerRamName ? ` (${buyerRamName})` : ''
        }`;

        const tbsIncomeCat = catBySlug.get('penjualan-tbs');
        if (calc.grossRevenueIdr > 0 && tbsIncomeCat) {
            await tx.transaction.create({
                data: {
                    workspaceId: workspace.id,
                    estateId,
                    harvestRecordId: harvest.id,
                    categoryId: tbsIncomeCat.id,
                    recordedByUserId: user.id,
                    clientUuid: generateUuid(),
                    idempotencyKey: `${idempotencyKey}:income`,
                    type: 'income',
                    amountIdr: BigInt(calc.grossRevenueIdr),
                    transactionDate: input.harvestDate,
                    description: `Panen TBS: ${summaryLabel}`,
                },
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
                await tx.transaction.create({
                    data: {
                        workspaceId: workspace.id,
                        estateId,
                        harvestRecordId: harvest.id,
                        categoryId: cat.id,
                        recordedByUserId: user.id,
                        clientUuid: generateUuid(),
                        idempotencyKey: `${idempotencyKey}:${item.slug}`,
                        type: 'expense',
                        amountIdr: BigInt(item.amount),
                        transactionDate: input.harvestDate,
                        description: `${item.label} (${summaryLabel})`,
                    },
                });
            }
        }

        if (calc.pricePerKgSnapshot > 0) {
            await tx.tbsPriceReference.upsert({
                where: { clientUuid: harvest.clientUuid },
                update: {
                    pricePerKg: BigInt(calc.pricePerKgSnapshot),
                    effectiveDate: input.harvestDate,
                    buyerName: buyerRamName || 'Harga Panen Pribadi',
                    notes: `Tercatat otomatis dari panen ${summaryLabel}`,
                    deletedAt: null,
                },
                create: {
                    workspaceId: workspace.id,
                    clientUuid: harvest.clientUuid,
                    province: workspace.defaultRegion || 'Pribadi',
                    buyerName: buyerRamName || 'Harga Panen Pribadi',
                    pricePerKg: BigInt(calc.pricePerKgSnapshot),
                    effectiveDate: input.harvestDate,
                    notes: `Tercatat otomatis dari panen ${summaryLabel}`,
                },
            });
        }

        return harvest;
    }
}
