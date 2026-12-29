import type {
    SyncPullResponseDto,
    SyncPushResponseDto,
    TbsPriceReferenceDto,
} from '@sawit/shared';
import { localDb } from '@/db/localDb';
import { apiRequest } from '@/lib/apiClient';

let syncInFlight: Promise<void> | null = null;

export async function refreshPublicPricesFromCloud(): Promise<void> {
    try {
        const res = await apiRequest<{ data: TbsPriceReferenceDto[] }>('/public/price-references');
        if (res?.data?.length) {
            const existingList = await localDb.priceReferences.bulkGet(res.data.map((p) => p.clientUuid));
            const existingMap = new Map(
                existingList.filter((p): p is NonNullable<typeof p> => Boolean(p)).map((p) => [p.clientUuid, p]),
            );
            const toPut = res.data
                .filter((p) => {
                    const local = existingMap.get(p.clientUuid);
                    if (!local) return true;
                    if (local.deletedAt !== null || local.updatedAt > p.updatedAt) return false;
                    return true;
                })
                .map((p) => ({ ...p, syncStatus: 'synced' as const }));
            if (toPut.length > 0) {
                await localDb.priceReferences.bulkPut(toPut);
            }
        }
    } catch {
        // Offline or unreachable — keep cached local prices quietly
    }
}

export function runDeltaSync(token: string): Promise<void> {
    if (syncInFlight) return syncInFlight;

    syncInFlight = (async () => {
        // 1. Gather all local pending records
        const [pendingEstates, pendingCategories, pendingHarvests, pendingTxs, pendingPrices] = await Promise.all([
            localDb.estates.where('syncStatus').equals('pending').toArray(),
            localDb.categories.where('syncStatus').equals('pending').toArray(),
            localDb.harvests.where('syncStatus').equals('pending').toArray(),
            localDb.transactions.where('syncStatus').equals('pending').toArray(),
            localDb.priceReferences.where('syncStatus').equals('pending').toArray(),
        ]);

        const hasPending =
            pendingEstates.length > 0 ||
            pendingCategories.length > 0 ||
            pendingHarvests.length > 0 ||
            pendingTxs.length > 0 ||
            pendingPrices.length > 0;

        let acceptedHarvestUuids: string[] = [];

        if (hasPending) {
            const pushRes = await apiRequest<SyncPushResponseDto>('/sync/push', {
                method: 'POST',
                token,
                body: {
                    estates: pendingEstates.map((e) => ({
                        clientUuid: e.clientUuid,
                        name: e.name,
                        areaHectares: e.areaHectares,
                        treeCount: e.treeCount,
                        plantingYear: e.plantingYear,
                        locationLabel: e.locationLabel,
                        isActive: e.isActive,
                        updatedAt: e.updatedAt,
                        deletedAt: e.deletedAt,
                    })),
                    categories: pendingCategories.map((c) => ({
                        clientUuid: c.clientUuid,
                        type: c.type,
                        groupName: c.groupName,
                        name: c.name,
                        slug: c.slug,
                        updatedAt: c.updatedAt,
                        deletedAt: c.deletedAt,
                    })),
                    harvests: pendingHarvests.map((h) => ({
                        clientUuid: h.clientUuid,
                        idempotencyKey: h.idempotencyKey,
                        estateUuid: h.estateUuid,
                        harvestDate: h.harvestDate,
                        grossWeightKg: h.grossWeightKg,
                        tareWeightKg: h.tareWeightKg,
                        sortationPercent: h.sortationPercent,
                        pricePerKg: h.pricePerKgSnapshot,
                        bunchCount: h.bunchCount,
                        laborMode: h.laborMode,
                        laborRate: h.laborRate,
                        langsirMode: h.langsirMode,
                        langsirRate: h.langsirRate,
                        transportMode: h.transportMode,
                        transportRate: h.transportRate,
                        otherDeductionIdr: h.otherDeductionIdr,
                        buyerRamName: h.buyerRamName,
                        notes: h.notes,
                        updatedAt: h.updatedAt,
                        deletedAt: h.deletedAt,
                    })),
                    transactions: pendingTxs.map((t) => ({
                        clientUuid: t.clientUuid,
                        idempotencyKey: t.idempotencyKey,
                        estateUuid: t.estateUuid,
                        harvestUuid: t.harvestUuid,
                        categorySlug: t.categorySlug,
                        type: t.type,
                        amountIdr: t.amountIdr,
                        transactionDate: t.transactionDate,
                        description: t.description,
                        updatedAt: t.updatedAt,
                        deletedAt: t.deletedAt,
                    })),
                    priceReferences: pendingPrices
                        .filter((p) => !p.isPublic)
                        .map((p) => ({
                            clientUuid: p.clientUuid,
                            province: p.province,
                            regency: p.regency,
                            buyerName: p.buyerName || p.province,
                            treeAgeYears: p.treeAgeYears,
                            pricePerKg: p.pricePerKg,
                            effectiveDate: p.effectiveDate,
                            notes: p.notes,
                            updatedAt: p.updatedAt,
                            deletedAt: p.deletedAt,
                        })),
                },
            });

            acceptedHarvestUuids = pushRes.accepted.harvests;

            await localDb.transaction(
                'rw',
                [localDb.estates, localDb.categories, localDb.harvests, localDb.transactions, localDb.priceReferences],
                async () => {
                    for (const uuid of pushRes.accepted.estates) {
                        await localDb.estates.update(uuid, { syncStatus: 'synced' });
                    }
                    for (const uuid of pushRes.accepted.categories ?? []) {
                        await localDb.categories.update(uuid, { syncStatus: 'synced' });
                    }
                    for (const uuid of pushRes.accepted.harvests) {
                        await localDb.harvests.update(uuid, { syncStatus: 'synced' });
                    }
                    for (const uuid of pushRes.accepted.transactions) {
                        await localDb.transactions.update(uuid, { syncStatus: 'synced' });
                    }
                    for (const uuid of pushRes.accepted.priceReferences) {
                        await localDb.priceReferences.update(uuid, { syncStatus: 'synced' });
                    }
                },
            );
        }

        // 2. Pull delta from server
        const cursorMeta = await localDb.syncMeta.get('last_synced_at');
        const isFullPull = !cursorMeta?.value;
        const query = cursorMeta?.value ? `?since=${encodeURIComponent(cursorMeta.value)}` : '';
        const pullRes = await apiRequest<SyncPullResponseDto>(`/sync/pull${query}`, { token });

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
                if (pullRes.estates.length > 0) {
                    await localDb.estates.bulkPut(
                        pullRes.estates.map((e) => ({ ...e, syncStatus: 'synced' as const })),
                    );
                }
                if (pullRes.categories.length > 0) {
                    const existingCats = await localDb.categories.toArray();
                    const pulledIds = new Set(pullRes.categories.map((c) => c.clientUuid));
                    const pulledKeys = new Map(
                        pullRes.categories.map((c) => [`${c.type}:${c.slug}`, c.clientUuid]),
                    );
                    const obsoleteIds = existingCats
                        .filter((c) => {
                            const serverUuid = pulledKeys.get(`${c.type}:${c.slug}`);
                            if (serverUuid !== undefined && serverUuid !== c.clientUuid) return true;
                            return isFullPull && c.syncStatus === 'synced' && !pulledIds.has(c.clientUuid);
                        })
                        .map((c) => c.clientUuid);
                    if (obsoleteIds.length > 0) {
                        await localDb.categories.bulkDelete(obsoleteIds);
                    }
                    await localDb.categories.bulkPut(
                        pullRes.categories.map((c) => ({ ...c, syncStatus: 'synced' as const })),
                    );
                }
                if (pullRes.harvests.length > 0) {
                    await localDb.harvests.bulkPut(
                        pullRes.harvests.map((h) => ({ ...h, syncStatus: 'synced' as const })),
                    );
                }
                // Replace local preview harvest ledger rows atomically only after server pull succeeds
                if (acceptedHarvestUuids.length > 0) {
                    const pulledHarvestIds = new Set(pullRes.harvests.map((h) => h.clientUuid));
                    for (const uuid of acceptedHarvestUuids) {
                        if (pulledHarvestIds.has(uuid)) {
                            await localDb.transactions.where('harvestUuid').equals(uuid).delete();
                        }
                    }
                }
                if (pullRes.transactions.length > 0) {
                    await localDb.transactions.bulkPut(
                        pullRes.transactions.map((t) => ({ ...t, syncStatus: 'synced' as const })),
                    );
                }
                if (pullRes.priceReferences.length > 0) {
                    const existingList = await localDb.priceReferences.bulkGet(
                        pullRes.priceReferences.map((p) => p.clientUuid),
                    );
                    const existingMap = new Map(
                        existingList
                            .filter((p): p is NonNullable<typeof p> => Boolean(p))
                            .map((p) => [p.clientUuid, p]),
                    );
                    const toPut = pullRes.priceReferences
                        .filter((p) => {
                            const local = existingMap.get(p.clientUuid);
                            if (!local) return true;
                            if (local.isPublic && (local.deletedAt !== null || local.updatedAt > p.updatedAt)) {
                                return false;
                            }
                            return local.syncStatus !== 'pending';
                        })
                        .map((p) => ({ ...p, syncStatus: 'synced' as const }));
                    if (toPut.length > 0) {
                        await localDb.priceReferences.bulkPut(toPut);
                    }
                }
                await localDb.syncMeta.put({
                    key: 'last_synced_at',
                    value: pullRes.serverTimestamp,
                });
            },
        );
    })().finally(() => {
        syncInFlight = null;
    });

    return syncInFlight;
}
