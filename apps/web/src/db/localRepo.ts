import {
    calculateHppPerKg,
    calculateTbsHarvest,
    DEFAULT_PALM_CATEGORIES,
    type EstateInput,
    type FinancialReportDto,
    formatIdr,
    formatNumberId,
    generateUuid,
    type HarvestInput,
    type PriceReferenceInput,
    todayIsoDate,
    type TransactionInput,
} from '@sawit/shared';
import Decimal from 'decimal.js';
import {
    localDb,
    type LocalCategory,
    type LocalEstate,
    type LocalHarvest,
    type LocalPriceReference,
    type LocalTransaction,
} from './localDb';

const FALLBACK_PUBLIC_PRICES = [
    {
        clientUuid: '10000000-0000-4000-8000-000000000001',
        province: 'Riau',
        regency: 'Kampar / Pelalawan',
        buyerName: 'Referensi Disbun Riau (Swadaya)',
        pricePerKg: 3150,
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000002',
        province: 'Sumatera Utara',
        regency: 'Labuhanbatu / Asahan',
        buyerName: 'Referensi RAM Swadaya Sumut',
        pricePerKg: 3020,
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000003',
        province: 'Jambi',
        regency: 'Muaro Jambi / Bungo',
        buyerName: 'Referensi Disbun Jambi',
        pricePerKg: 3080,
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000004',
        province: 'Kalimantan Tengah',
        regency: 'Kotawaringin Timur',
        buyerName: 'Referensi RAM Kalteng',
        pricePerKg: 2940,
    },
    {
        clientUuid: '10000000-0000-4000-8000-000000000005',
        province: 'Kalimantan Barat',
        regency: 'Sanggau / Ketapang',
        buyerName: 'Referensi RAM Kalbar',
        pricePerKg: 2890,
    },
];

let bootstrapPromise: Promise<void> | null = null;

export async function clearWorkspaceLocalData(reseedGuest: boolean): Promise<void> {
    await localDb.transaction(
        'rw',
        [
            localDb.estates,
            localDb.categories,
            localDb.harvests,
            localDb.transactions,
            localDb.priceReferences,
            localDb.syncMeta,
        ],
        async () => {
            await localDb.estates.clear();
            await localDb.categories.clear();
            await localDb.harvests.clear();
            await localDb.transactions.clear();
            const privatePriceIds = await localDb.priceReferences
                .filter((p) => !p.isPublic)
                .primaryKeys();
            if (privatePriceIds.length > 0) {
                await localDb.priceReferences.bulkDelete(privatePriceIds);
            }
            await localDb.syncMeta.bulkDelete(['last_synced_at', 'owner_workspace_id']);
        },
    );
    bootstrapPromise = null;
    if (reseedGuest) {
        await ensureLocalBootstrap();
    }
}

export function ensureLocalBootstrap(): Promise<void> {
    if (!bootstrapPromise) {
        bootstrapPromise = (async () => {
            const now = new Date().toISOString();
            const today = todayIsoDate();

            const catCount = await localDb.categories.count();
            if (catCount === 0) {
                await localDb.categories.bulkPut(
                    DEFAULT_PALM_CATEGORIES.map((c) => ({
                        clientUuid: generateUuid(),
                        type: c.type,
                        groupName: c.groupName,
                        name: c.name,
                        slug: c.slug,
                        isSystemDefault: true,
                        updatedAt: now,
                        deletedAt: null,
                        syncStatus: 'synced',
                    })),
                );
            } else {
                // Deduplicate any categories that share the same (type, slug) from guest-to-cloud sync
                const allCats = await localDb.categories.filter((c) => !c.deletedAt).toArray();
                const seenByKey = new Map<string, LocalCategory>();
                const duplicateIds: string[] = [];
                for (const cat of allCats) {
                    const key = `${cat.type}:${cat.slug}`;
                    const prev = seenByKey.get(key);
                    if (!prev) {
                        seenByKey.set(key, cat);
                        continue;
                    }
                    // Prefer the newer updatedAt (server-pulled record)
                    if (cat.updatedAt >= prev.updatedAt) {
                        duplicateIds.push(prev.clientUuid);
                        seenByKey.set(key, cat);
                    } else {
                        duplicateIds.push(cat.clientUuid);
                    }
                }
                if (duplicateIds.length > 0) {
                    await localDb.categories.bulkDelete(duplicateIds);
                }
            }

            const estateCount = await localDb.estates.count();
            if (estateCount === 0) {
                await localDb.estates.put({
                    clientUuid: generateUuid(),
                    name: 'Kebun Utama',
                    areaHectares: 2,
                    treeCount: null,
                    plantingYear: null,
                    locationLabel: null,
                    isActive: true,
                    updatedAt: now,
                    deletedAt: null,
                    syncStatus: 'pending',
                });
            }

            const priceCount = await localDb.priceReferences.count();
            if (priceCount === 0) {
                await localDb.priceReferences.bulkPut(
                    FALLBACK_PUBLIC_PRICES.map((p) => ({
                        clientUuid: p.clientUuid,
                        isPublic: true,
                        province: p.province,
                        regency: p.regency,
                        buyerName: p.buyerName,
                        treeAgeYears: 10,
                        pricePerKg: p.pricePerKg,
                        effectiveDate: today,
                        notes: 'Referensi indikatif lokal',
                        updatedAt: now,
                        deletedAt: null,
                        syncStatus: 'synced',
                    })),
                );
            }
        })();
    }
    return bootstrapPromise;
}

export async function getLastUsedPrice(): Promise<number> {
    const meta = await localDb.syncMeta.get('last_used_price_idr');
    if (meta) {
        const parsed = Number.parseInt(meta.value, 10);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return 3000;
}

export async function setLastUsedPrice(pricePerKg: number): Promise<void> {
    if (pricePerKg > 0) {
        await localDb.syncMeta.put({ key: 'last_used_price_idr', value: String(Math.round(pricePerKg)) });
    }
}

export async function saveEstateLocal(input: EstateInput): Promise<LocalEstate> {
    const now = new Date().toISOString();
    const record: LocalEstate = {
        clientUuid: input.clientUuid || generateUuid(),
        name: input.name.trim(),
        areaHectares: Number(input.areaHectares) || 0,
        treeCount: input.treeCount ?? null,
        plantingYear: input.plantingYear ?? null,
        locationLabel: input.locationLabel?.trim() || null,
        isActive: input.isActive ?? true,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
    };
    await localDb.estates.put(record);
    return record;
}

export async function deleteEstateLocal(clientUuid: string): Promise<void> {
    const existing = await localDb.estates.get(clientUuid);
    if (!existing) return;
    const now = new Date().toISOString();
    await localDb.estates.put({
        ...existing,
        isActive: false,
        deletedAt: now,
        updatedAt: now,
        syncStatus: 'pending',
    });
}

export async function recordHarvestLocal(input: HarvestInput): Promise<LocalHarvest> {
    const clientUuid = input.clientUuid || generateUuid();
    const idempotencyKey = input.idempotencyKey || clientUuid;
    const now = new Date().toISOString();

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

    const harvest: LocalHarvest = {
        clientUuid,
        idempotencyKey,
        estateUuid: input.estateUuid ?? null,
        harvestDate: input.harvestDate,
        grossWeightKg: calc.grossWeightKg,
        tareWeightKg: calc.tareWeightKg,
        sortationPercent: calc.sortationPercent,
        sortationWeightKg: calc.sortationWeightKg,
        netWeightKg: calc.netWeightKg,
        bunchCount: calc.bunchCount,
        bjrKg: calc.bjrKg,
        pricePerKgSnapshot: calc.pricePerKgSnapshot,
        grossRevenueIdr: calc.grossRevenueIdr,
        harvestLaborIdr: calc.harvestLaborIdr,
        langsirIdr: calc.langsirIdr,
        transportIdr: calc.transportIdr,
        otherDeductionIdr: calc.otherDeductionIdr,
        harvestCostTotalIdr: calc.harvestCostTotalIdr,
        netRevenueIdr: calc.netRevenueIdr,
        laborMode: input.laborMode ?? 'per_kg',
        laborRate: input.laborRate ?? 0,
        langsirMode: input.langsirMode ?? 'per_kg',
        langsirRate: input.langsirRate ?? 0,
        transportMode: input.transportMode ?? 'per_kg',
        transportRate: input.transportRate ?? 0,
        buyerRamName,
        notes,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
    };

    const summaryLabel = `${formatNumberId(calc.netWeightKg, 2)} kg @ ${formatIdr(calc.pricePerKgSnapshot)}${
        buyerRamName ? ` (${buyerRamName})` : ''
    }`;

    const txs: LocalTransaction[] = [];
    if (calc.grossRevenueIdr > 0) {
        txs.push({
            clientUuid: generateUuid(),
            idempotencyKey: `${idempotencyKey}:income`,
            estateUuid: input.estateUuid ?? null,
            harvestUuid: clientUuid,
            categorySlug: 'penjualan-tbs',
            type: 'income',
            amountIdr: calc.grossRevenueIdr,
            transactionDate: input.harvestDate,
            description: `Panen TBS: ${summaryLabel}`,
            updatedAt: now,
            deletedAt: null,
            syncStatus: 'synced', // Harvest sync creates authoritative linked ledger rows on server
        });
    }

    const expenses: Array<{ slug: string; amount: number; label: string }> = [
        { slug: 'upah-panen', amount: calc.harvestLaborIdr, label: 'Upah Panen TBS' },
        { slug: 'ongkos-langsir', amount: calc.langsirIdr, label: 'Ongkos Langsir Panen' },
        { slug: 'muat-angkut', amount: calc.transportIdr, label: 'Ongkos Muat & Angkut Panen' },
        { slug: 'potongan-lain-panen', amount: calc.otherDeductionIdr, label: 'Potongan Lain / Kasbon Panen' },
    ];

    for (const item of expenses) {
        if (item.amount > 0) {
            txs.push({
                clientUuid: generateUuid(),
                idempotencyKey: `${idempotencyKey}:${item.slug}`,
                estateUuid: input.estateUuid ?? null,
                harvestUuid: clientUuid,
                categorySlug: item.slug,
                type: 'expense',
                amountIdr: item.amount,
                transactionDate: input.harvestDate,
                description: `${item.label} (${summaryLabel})`,
                updatedAt: now,
                deletedAt: null,
                syncStatus: 'synced',
            });
        }
    }

    await localDb.transaction('rw', [localDb.harvests, localDb.transactions, localDb.priceReferences, localDb.syncMeta], async () => {
        await localDb.harvests.put(harvest);
        if (txs.length > 0) {
            await localDb.transactions.bulkPut(txs);
        }
        if (calc.pricePerKgSnapshot > 0) {
            await localDb.priceReferences.put({
                clientUuid: harvest.clientUuid,
                isPublic: false,
                province: 'Pribadi',
                regency: null,
                buyerName: buyerRamName || 'Harga Panen Pribadi',
                treeAgeYears: null,
                pricePerKg: calc.pricePerKgSnapshot,
                effectiveDate: input.harvestDate,
                notes: `Panen ${summaryLabel}`,
                updatedAt: now,
                deletedAt: null,
                syncStatus: 'synced',
            });
            await localDb.syncMeta.put({
                key: 'last_used_price_idr',
                value: String(calc.pricePerKgSnapshot),
            });
        }
    });

    return harvest;
}

export async function updateHarvestLocal(
    clientUuid: string,
    input: HarvestInput,
): Promise<LocalHarvest | null> {
    const existing = await localDb.harvests.get(clientUuid);
    if (!existing || existing.deletedAt) return null;

    const now = new Date().toISOString();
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

    const updated: LocalHarvest = {
        ...existing,
        estateUuid: input.estateUuid ?? null,
        harvestDate: input.harvestDate,
        grossWeightKg: calc.grossWeightKg,
        tareWeightKg: calc.tareWeightKg,
        sortationPercent: calc.sortationPercent,
        sortationWeightKg: calc.sortationWeightKg,
        netWeightKg: calc.netWeightKg,
        bunchCount: calc.bunchCount,
        bjrKg: calc.bjrKg,
        pricePerKgSnapshot: calc.pricePerKgSnapshot,
        grossRevenueIdr: calc.grossRevenueIdr,
        harvestLaborIdr: calc.harvestLaborIdr,
        langsirIdr: calc.langsirIdr,
        transportIdr: calc.transportIdr,
        otherDeductionIdr: calc.otherDeductionIdr,
        harvestCostTotalIdr: calc.harvestCostTotalIdr,
        netRevenueIdr: calc.netRevenueIdr,
        laborMode: input.laborMode ?? 'per_kg',
        laborRate: input.laborRate ?? 0,
        langsirMode: input.langsirMode ?? 'per_kg',
        langsirRate: input.langsirRate ?? 0,
        transportMode: input.transportMode ?? 'per_kg',
        transportRate: input.transportRate ?? 0,
        buyerRamName,
        notes,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
    };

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
            idempotencyKey: `${existing.idempotencyKey}:income`,
            type: 'income',
            slug: 'penjualan-tbs',
            amount: calc.grossRevenueIdr,
            description: `Panen TBS: ${summaryLabel}`,
        },
        {
            idempotencyKey: `${existing.idempotencyKey}:upah-panen`,
            type: 'expense',
            slug: 'upah-panen',
            amount: calc.harvestLaborIdr,
            description: `Upah Panen TBS (${summaryLabel})`,
        },
        {
            idempotencyKey: `${existing.idempotencyKey}:ongkos-langsir`,
            type: 'expense',
            slug: 'ongkos-langsir',
            amount: calc.langsirIdr,
            description: `Ongkos Langsir Panen (${summaryLabel})`,
        },
        {
            idempotencyKey: `${existing.idempotencyKey}:muat-angkut`,
            type: 'expense',
            slug: 'muat-angkut',
            amount: calc.transportIdr,
            description: `Ongkos Muat & Angkut Panen (${summaryLabel})`,
        },
        {
            idempotencyKey: `${existing.idempotencyKey}:potongan-lain-panen`,
            type: 'expense',
            slug: 'potongan-lain-panen',
            amount: calc.otherDeductionIdr,
            description: `Potongan Lain / Kasbon Panen (${summaryLabel})`,
        },
    ];

    await localDb.transaction(
        'rw',
        [localDb.harvests, localDb.transactions, localDb.priceReferences, localDb.syncMeta],
        async () => {
            await localDb.harvests.put(updated);

            const existingLinked = await localDb.transactions.where('harvestUuid').equals(clientUuid).toArray();
            const toPut: LocalTransaction[] = [];

            for (const slot of slots) {
                const matched =
                    existingLinked.find((t) => t.idempotencyKey === slot.idempotencyKey) ??
                    existingLinked.find((t) => t.categorySlug === slot.slug && t.type === slot.type);

                if (slot.amount > 0) {
                    if (matched) {
                        toPut.push({
                            ...matched,
                            estateUuid: input.estateUuid ?? null,
                            categorySlug: slot.slug,
                            type: slot.type,
                            amountIdr: slot.amount,
                            transactionDate: input.harvestDate,
                            description: slot.description,
                            updatedAt: now,
                            deletedAt: null,
                            syncStatus: 'synced',
                        });
                    } else {
                        toPut.push({
                            clientUuid: generateUuid(),
                            idempotencyKey: slot.idempotencyKey,
                            estateUuid: input.estateUuid ?? null,
                            harvestUuid: clientUuid,
                            categorySlug: slot.slug,
                            type: slot.type,
                            amountIdr: slot.amount,
                            transactionDate: input.harvestDate,
                            description: slot.description,
                            updatedAt: now,
                            deletedAt: null,
                            syncStatus: 'synced',
                        });
                    }
                } else if (matched && !matched.deletedAt) {
                    toPut.push({
                        ...matched,
                        deletedAt: now,
                        updatedAt: now,
                        syncStatus: 'synced',
                    });
                }
            }

            if (toPut.length > 0) {
                await localDb.transactions.bulkPut(toPut);
            }

            const existingPriceRef = await localDb.priceReferences.get(clientUuid);
            if (calc.pricePerKgSnapshot > 0) {
                await localDb.priceReferences.put({
                    clientUuid,
                    isPublic: false,
                    province: existingPriceRef?.province || 'Pribadi',
                    regency: existingPriceRef?.regency ?? null,
                    buyerName: buyerRamName || 'Harga Panen Pribadi',
                    treeAgeYears: existingPriceRef?.treeAgeYears ?? null,
                    pricePerKg: calc.pricePerKgSnapshot,
                    effectiveDate: input.harvestDate,
                    notes: `Panen ${summaryLabel}`,
                    updatedAt: now,
                    deletedAt: null,
                    syncStatus: 'synced',
                });
            } else if (existingPriceRef && !existingPriceRef.deletedAt) {
                await localDb.priceReferences.put({
                    ...existingPriceRef,
                    deletedAt: now,
                    updatedAt: now,
                    syncStatus: 'synced',
                });
            }
        },
    );

    return updated;
}

export async function deleteHarvestLocal(clientUuid: string): Promise<void> {
    const existing = await localDb.harvests.get(clientUuid);
    if (!existing) return;
    const now = new Date().toISOString();

    await localDb.transaction(
        'rw',
        [localDb.harvests, localDb.transactions, localDb.priceReferences],
        async () => {
            await localDb.harvests.put({
                ...existing,
                deletedAt: now,
                updatedAt: now,
                syncStatus: 'pending',
            });
            const linked = await localDb.transactions.where('harvestUuid').equals(clientUuid).toArray();
            if (linked.length > 0) {
                await localDb.transactions.bulkPut(
                    linked.map((t) => ({ ...t, deletedAt: now, updatedAt: now })),
                );
            }
            const linkedPrice = await localDb.priceReferences.get(clientUuid);
            if (linkedPrice && !linkedPrice.isPublic && !linkedPrice.deletedAt) {
                await localDb.priceReferences.put({
                    ...linkedPrice,
                    deletedAt: now,
                    updatedAt: now,
                    syncStatus: 'synced',
                });
            }
        },
    );
}

export async function createTransactionLocal(input: TransactionInput): Promise<LocalTransaction> {
    const now = new Date().toISOString();
    const record: LocalTransaction = {
        clientUuid: input.clientUuid || generateUuid(),
        idempotencyKey: input.idempotencyKey ?? null,
        estateUuid: input.estateUuid ?? null,
        harvestUuid: null,
        categorySlug: input.categorySlug,
        type: input.type,
        amountIdr: Math.round(input.amountIdr),
        transactionDate: input.transactionDate,
        description: input.description?.trim() || null,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
    };
    await localDb.transactions.put(record);
    return record;
}

export async function updateTransactionLocal(
    clientUuid: string,
    input: TransactionInput,
): Promise<LocalTransaction | null> {
    const existing = await localDb.transactions.get(clientUuid);
    if (!existing || existing.deletedAt) return null;

    const now = new Date().toISOString();
    const updated: LocalTransaction = {
        ...existing,
        estateUuid: input.estateUuid ?? null,
        categorySlug: input.categorySlug,
        type: input.type,
        amountIdr: Math.round(input.amountIdr),
        transactionDate: input.transactionDate,
        description: input.description?.trim() || null,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
    };
    await localDb.transactions.put(updated);
    return updated;
}

export async function createCategoryLocal(input: {
    type: 'income' | 'expense';
    name: string;
    groupName?: string;
}): Promise<LocalCategory> {
    const trimmedName = input.name.trim();
    const trimmedGroup = input.groupName?.trim() || 'Kategori Pribadi';
    const baseSlug =
        trimmedName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 72) || 'kategori-kustom';

    const existing = await localDb.categories
        .filter((c) => !c.deletedAt && c.type === input.type)
        .toArray();
    const sameName = existing.find((c) => c.name.toLowerCase() === trimmedName.toLowerCase());
    if (sameName) return sameName;

    let slug = baseSlug;
    if (existing.some((c) => c.slug === slug)) {
        slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    }

    const now = new Date().toISOString();
    const record: LocalCategory = {
        clientUuid: generateUuid(),
        type: input.type,
        groupName: trimmedGroup,
        name: trimmedName,
        slug,
        isSystemDefault: false,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
    };
    await localDb.categories.put(record);
    return record;
}

export async function updateCategoryLocal(
    clientUuid: string,
    input: { name: string; groupName?: string },
): Promise<LocalCategory | null> {
    const existing = await localDb.categories.get(clientUuid);
    if (!existing || existing.deletedAt) return null;

    const trimmedName = input.name.trim();
    if (trimmedName.length < 2) {
        throw new Error('Nama kategori minimal 2 karakter.');
    }

    const activeSameType = await localDb.categories
        .filter((c) => !c.deletedAt && c.type === existing.type && c.clientUuid !== clientUuid)
        .toArray();
    if (activeSameType.some((c) => c.name.toLowerCase() === trimmedName.toLowerCase())) {
        throw new Error('Nama kategori sudah digunakan.');
    }

    const updated: LocalCategory = {
        ...existing,
        name: trimmedName,
        groupName: input.groupName?.trim() || existing.groupName || 'Kategori Pribadi',
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
    };
    await localDb.categories.put(updated);
    return updated;
}

export async function renameCategoryGroupLocal(
    type: 'income' | 'expense',
    oldGroupName: string,
    newGroupName: string,
): Promise<number> {
    const trimmedNew = newGroupName.trim();
    if (trimmedNew.length < 2) {
        throw new Error('Judul kelompok minimal 2 karakter.');
    }
    if (oldGroupName.trim() === trimmedNew) return 0;

    const targets = await localDb.categories
        .filter((c) => !c.deletedAt && c.type === type && c.groupName === oldGroupName)
        .toArray();
    if (targets.length === 0) return 0;

    const now = new Date().toISOString();
    await localDb.categories.bulkPut(
        targets.map((c) => ({
            ...c,
            groupName: trimmedNew,
            updatedAt: now,
            syncStatus: 'pending' as const,
        })),
    );
    return targets.length;
}

export async function deleteCategoryLocal(clientUuid: string): Promise<void> {
    const existing = await localDb.categories.get(clientUuid);
    if (!existing) return;
    const now = new Date().toISOString();
    await localDb.categories.put({
        ...existing,
        deletedAt: now,
        updatedAt: now,
        syncStatus: 'pending',
    });
}

export async function deleteTransactionLocal(clientUuid: string): Promise<void> {
    const existing = await localDb.transactions.get(clientUuid);
    if (!existing) return;
    const now = new Date().toISOString();
    await localDb.transactions.put({
        ...existing,
        deletedAt: now,
        updatedAt: now,
        syncStatus: 'pending',
    });
}

export async function createPriceReferenceLocal(input: PriceReferenceInput): Promise<LocalPriceReference> {
    const now = new Date().toISOString();
    const record: LocalPriceReference = {
        clientUuid: input.clientUuid || generateUuid(),
        isPublic: false,
        province: input.province.trim(),
        regency: input.regency?.trim() || null,
        buyerName: input.buyerName.trim(),
        treeAgeYears: input.treeAgeYears ?? null,
        pricePerKg: Math.round(input.pricePerKg),
        effectiveDate: input.effectiveDate,
        notes: input.notes?.trim() || null,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
    };
    await localDb.priceReferences.put(record);
    return record;
}

export async function updatePriceReferenceLocal(
    clientUuid: string,
    input: PriceReferenceInput,
): Promise<void> {
    const existing = await localDb.priceReferences.get(clientUuid);
    if (!existing) return;
    const now = new Date().toISOString();
    await localDb.priceReferences.put({
        ...existing,
        province: input.province.trim(),
        regency: input.regency !== undefined ? input.regency?.trim() || null : existing.regency,
        buyerName: input.buyerName.trim(),
        pricePerKg: Math.round(input.pricePerKg),
        effectiveDate: input.effectiveDate,
        notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
        updatedAt: now,
        syncStatus: existing.isPublic ? 'synced' : 'pending',
    });
}

export async function deletePriceReferenceLocal(clientUuid: string): Promise<void> {
    const existing = await localDb.priceReferences.get(clientUuid);
    if (!existing) return;
    const now = new Date().toISOString();
    await localDb.priceReferences.put({
        ...existing,
        deletedAt: now,
        updatedAt: now,
        syncStatus: existing.isPublic ? 'synced' : 'pending',
    });
}

function monthLabelId(yearMonth: string): string {
    const parsed = new Date(`${yearMonth}-01T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return yearMonth;
    return new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' }).format(parsed);
}

export function computeLocalFinancialReport(params: {
    from: string;
    to: string;
    estateUuid: string | null;
    estates: LocalEstate[];
    harvests: LocalHarvest[];
    transactions: LocalTransaction[];
    categoryMap: Map<string, { name: string; groupName: string }>;
}): FinancialReportDto {
    const { from, to, estateUuid, estates, harvests, transactions, categoryMap } = params;

    const activeEstates = estates.filter((e) => !e.deletedAt && e.isActive && (!estateUuid || e.clientUuid === estateUuid));
    const filteredTx = transactions.filter(
        (t) =>
            !t.deletedAt &&
            t.transactionDate >= from &&
            t.transactionDate <= to &&
            (!estateUuid || t.estateUuid === estateUuid),
    );
    const filteredHarvests = harvests.filter(
        (h) =>
            !h.deletedAt &&
            h.harvestDate >= from &&
            h.harvestDate <= to &&
            (!estateUuid || h.estateUuid === estateUuid),
    );

    let totalIncomeIdr = 0;
    let totalExpenseIdr = 0;
    const monthlyMap = new Map<string, { incomeIdr: number; expenseIdr: number }>();
    const expenseCatMap = new Map<string, { categorySlug: string; categoryName: string; groupName: string; amountIdr: number }>();

    for (const tx of filteredTx) {
        const ym = tx.transactionDate.slice(0, 7);
        const bucket = monthlyMap.get(ym) ?? { incomeIdr: 0, expenseIdr: 0 };
        if (tx.type === 'income') {
            totalIncomeIdr += tx.amountIdr;
            bucket.incomeIdr += tx.amountIdr;
        } else {
            totalExpenseIdr += tx.amountIdr;
            bucket.expenseIdr += tx.amountIdr;
            const catMeta = categoryMap.get(tx.categorySlug);
            const cur = expenseCatMap.get(tx.categorySlug) ?? {
                categorySlug: tx.categorySlug,
                categoryName: catMeta?.name ?? tx.categorySlug,
                groupName: catMeta?.groupName ?? 'Lainnya',
                amountIdr: 0,
            };
            cur.amountIdr += tx.amountIdr;
            expenseCatMap.set(tx.categorySlug, cur);
        }
        monthlyMap.set(ym, bucket);
    }

    const totalNetWeightKg = filteredHarvests
        .reduce((acc, h) => acc.add(h.netWeightKg), new Decimal(0))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toNumber();
    const totalHarvestGross = filteredHarvests.reduce((s, h) => s + h.grossRevenueIdr, 0);

    const hppPerKg = calculateHppPerKg(totalExpenseIdr, totalNetWeightKg);
    const averagePricePerKg =
        totalNetWeightKg > 0
            ? new Decimal(totalHarvestGross).div(totalNetWeightKg).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
            : null;
    const marginPerKg = averagePricePerKg !== null && hppPerKg !== null ? averagePricePerKg - hppPerKg : null;

    const totalAreaHectares = activeEstates
        .reduce((acc, e) => acc.add(e.areaHectares), new Decimal(0))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toNumber();
    const yieldTonPerHectare =
        totalAreaHectares > 0 && totalNetWeightKg > 0
            ? new Decimal(totalNetWeightKg).div(1000).div(totalAreaHectares).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()
            : null;

    return {
        from,
        to,
        estateUuid,
        totalIncomeIdr,
        totalExpenseIdr,
        netProfitIdr: totalIncomeIdr - totalExpenseIdr,
        totalNetWeightKg,
        harvestCount: filteredHarvests.length,
        hppPerKg,
        averagePricePerKg,
        marginPerKg,
        totalAreaHectares,
        yieldTonPerHectare,
        monthlySeries: Array.from(monthlyMap.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([month, v]) => ({
                month,
                label: monthLabelId(month),
                incomeIdr: v.incomeIdr,
                expenseIdr: v.expenseIdr,
                netIdr: v.incomeIdr - v.expenseIdr,
            })),
        expenseByCategory: Array.from(expenseCatMap.values())
            .sort((a, b) => b.amountIdr - a.amountIdr)
            .map((item) => ({
                ...item,
                sharePercent:
                    totalExpenseIdr > 0
                        ? new Decimal(item.amountIdr).mul(100).div(totalExpenseIdr).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber()
                        : 0,
            })),
        estateBreakdown: activeEstates.map((est) => {
            const eIncome = filteredTx
                .filter((t) => t.estateUuid === est.clientUuid && t.type === 'income')
                .reduce((s, t) => s + t.amountIdr, 0);
            const eExpense = filteredTx
                .filter((t) => t.estateUuid === est.clientUuid && t.type === 'expense')
                .reduce((s, t) => s + t.amountIdr, 0);
            const eWeight = filteredHarvests
                .filter((h) => h.estateUuid === est.clientUuid)
                .reduce((s, h) => s.add(h.netWeightKg), new Decimal(0))
                .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
                .toNumber();
            return {
                clientUuid: est.clientUuid,
                name: est.name,
                areaHectares: est.areaHectares,
                netWeightKg: eWeight,
                yieldTonPerHectare:
                    est.areaHectares > 0 && eWeight > 0
                        ? new Decimal(eWeight).div(1000).div(est.areaHectares).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()
                        : null,
                incomeIdr: eIncome,
                expenseIdr: eExpense,
                netProfitIdr: eIncome - eExpense,
                hppPerKg: calculateHppPerKg(eExpense, eWeight),
            };
        }),
    };
}

export function buildLocalCsv(
    transactions: LocalTransaction[],
    categoryMap: Map<string, { name: string; groupName: string }>,
    estateMap: Map<string, string>,
): string {
    const safeCell = (val: string) => {
        const guarded = val.length > 0 && ['=', '+', '-', '@', '\t', '\r'].includes(val[0]) ? `'${val}` : val;
        return `"${guarded.replace(/"/g, '""')}"`;
    };
    const rows = [
        ['Tanggal', 'Tipe', 'Kelompok', 'Kategori', 'Kebun', 'Jumlah (Rp)', 'Keterangan'].map(safeCell).join(','),
    ];
    for (const tx of transactions) {
        const cat = categoryMap.get(tx.categorySlug);
        rows.push(
            [
                safeCell(tx.transactionDate),
                safeCell(tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
                safeCell(cat?.groupName ?? '-'),
                safeCell(cat?.name ?? tx.categorySlug),
                safeCell(tx.estateUuid ? estateMap.get(tx.estateUuid) ?? 'Umum' : 'Umum'),
                String(tx.amountIdr),
                safeCell(tx.description ?? ''),
            ].join(','),
        );
    }
    return `\uFEFF${rows.join('\r\n')}`;
}
