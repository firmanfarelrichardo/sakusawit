import {
    Estate,
    HarvestRecord,
    TbsPriceReference,
    Transaction,
    TransactionCategory,
    User,
    Workspace,
} from '@prisma/client';
import type {
    AuthUserDto,
    EstateDto,
    HarvestRecordDto,
    TbsPriceReferenceDto,
    TransactionCategoryDto,
    TransactionDto,
    WorkspaceDto,
    WorkspaceRole,
} from '@sawit/shared';

export function serializeUser(user: User): AuthUserDto {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
    };
}

export function serializeWorkspace(ws: Workspace, role?: WorkspaceRole): WorkspaceDto {
    return {
        id: ws.id,
        clientUuid: ws.clientUuid,
        name: ws.name,
        planTier: ws.planTier,
        defaultRegion: ws.defaultRegion,
        ...(role ? { role } : {}),
    };
}

export function serializeEstate(estate: Estate): EstateDto {
    return {
        clientUuid: estate.clientUuid,
        name: estate.name,
        areaHectares: Number(estate.areaHectares),
        treeCount: estate.treeCount,
        plantingYear: estate.plantingYear,
        locationLabel: estate.locationLabel,
        isActive: estate.isActive,
        updatedAt: estate.updatedAt.toISOString(),
        deletedAt: estate.deletedAt ? estate.deletedAt.toISOString() : null,
    };
}

export function serializeCategory(cat: TransactionCategory): TransactionCategoryDto {
    return {
        clientUuid: cat.clientUuid,
        type: cat.type === 'income' ? 'income' : 'expense',
        groupName: cat.groupName,
        name: cat.name,
        slug: cat.slug,
        isSystemDefault: cat.isSystemDefault,
        updatedAt: cat.updatedAt.toISOString(),
        deletedAt: cat.deletedAt ? cat.deletedAt.toISOString() : null,
    };
}

function normalizeLaborMode(mode: string): HarvestRecordDto['laborMode'] {
    if (mode === 'per_kg' || mode === 'per_bunch' || mode === 'flat') return mode;
    return mode === 'fixed' ? 'flat' : 'per_kg';
}

function normalizeSimpleCostMode(mode: string): HarvestRecordDto['langsirMode'] {
    if (mode === 'per_kg' || mode === 'flat') return mode;
    return mode === 'fixed' ? 'flat' : 'per_kg';
}

export function serializeHarvest(
    h: HarvestRecord & { estate?: { clientUuid: string } | null },
): HarvestRecordDto {
    return {
        clientUuid: h.clientUuid,
        idempotencyKey: h.idempotencyKey,
        estateUuid: h.estate?.clientUuid ?? null,
        harvestDate: h.harvestDate,
        grossWeightKg: Number(h.grossWeightKg),
        tareWeightKg: Number(h.tareWeightKg),
        sortationPercent: Number(h.sortationPercent),
        sortationWeightKg: Number(h.sortationWeightKg),
        netWeightKg: Number(h.netWeightKg),
        bunchCount: h.bunchCount,
        bjrKg: h.bjrKg !== null ? Number(h.bjrKg) : null,
        pricePerKgSnapshot: Number(h.pricePerKgSnapshot),
        grossRevenueIdr: Number(h.grossRevenueIdr),
        harvestLaborIdr: Number(h.harvestLaborIdr),
        langsirIdr: Number(h.langsirIdr),
        transportIdr: Number(h.transportIdr),
        otherDeductionIdr: Number(h.otherDeductionIdr),
        harvestCostTotalIdr: Number(h.harvestCostTotalIdr),
        netRevenueIdr: Number(h.netRevenueIdr),
        laborMode: normalizeLaborMode(h.laborMode),
        laborRate: Number(h.laborRate),
        langsirMode: normalizeSimpleCostMode(h.langsirMode),
        langsirRate: Number(h.langsirRate),
        transportMode: normalizeSimpleCostMode(h.transportMode),
        transportRate: Number(h.transportRate),
        buyerRamName: h.buyerRamName,
        notes: h.notes,
        updatedAt: h.updatedAt.toISOString(),
        deletedAt: h.deletedAt ? h.deletedAt.toISOString() : null,
    };
}

export function serializeTransaction(
    t: Transaction & {
        estate?: { clientUuid: string } | null;
        harvestRecord?: { clientUuid: string } | null;
        category: { slug: string };
    },
): TransactionDto {
    return {
        clientUuid: t.clientUuid,
        idempotencyKey: t.idempotencyKey,
        estateUuid: t.estate?.clientUuid ?? null,
        harvestUuid: t.harvestRecord?.clientUuid ?? null,
        categorySlug: t.category.slug,
        type: t.type === 'income' ? 'income' : 'expense',
        amountIdr: Number(t.amountIdr),
        transactionDate: t.transactionDate,
        description: t.description,
        updatedAt: t.updatedAt.toISOString(),
        deletedAt: t.deletedAt ? t.deletedAt.toISOString() : null,
    };
}

export function serializePriceReference(ref: TbsPriceReference): TbsPriceReferenceDto {
    return {
        clientUuid: ref.clientUuid,
        isPublic: ref.workspaceId === null,
        province: ref.province,
        regency: ref.regency,
        buyerName: ref.buyerName,
        treeAgeYears: ref.treeAgeYears,
        pricePerKg: Number(ref.pricePerKg),
        effectiveDate: ref.effectiveDate,
        notes: ref.notes,
        updatedAt: ref.updatedAt.toISOString(),
        deletedAt: ref.deletedAt ? ref.deletedAt.toISOString() : null,
    };
}
