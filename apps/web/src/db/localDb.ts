import Dexie, { type EntityTable } from 'dexie';
import type {
    EstateDto,
    HarvestRecordDto,
    TbsPriceReferenceDto,
    TransactionCategoryDto,
    TransactionDto,
} from '@sawit/shared';

export type SyncStatus = 'synced' | 'pending';

export interface LocalEstate extends EstateDto {
    syncStatus: SyncStatus;
}

export interface LocalCategory extends TransactionCategoryDto {
    syncStatus: SyncStatus;
}

export interface LocalHarvest extends HarvestRecordDto {
    syncStatus: SyncStatus;
}

export interface LocalTransaction extends TransactionDto {
    syncStatus: SyncStatus;
}

export interface LocalPriceReference extends TbsPriceReferenceDto {
    syncStatus: SyncStatus;
}

export interface SyncMetaRecord {
    key: string;
    value: string;
}

export class SawitLocalDb extends Dexie {
    estates!: EntityTable<LocalEstate, 'clientUuid'>;
    categories!: EntityTable<LocalCategory, 'clientUuid'>;
    harvests!: EntityTable<LocalHarvest, 'clientUuid'>;
    transactions!: EntityTable<LocalTransaction, 'clientUuid'>;
    priceReferences!: EntityTable<LocalPriceReference, 'clientUuid'>;
    syncMeta!: EntityTable<SyncMetaRecord, 'key'>;

    constructor() {
        super('SawitKalkulatorLocalDb');
        this.version(1).stores({
            estates: 'clientUuid, syncStatus, updatedAt, deletedAt',
            categories: 'clientUuid, type, slug, syncStatus, deletedAt',
            harvests: 'clientUuid, idempotencyKey, harvestDate, estateUuid, syncStatus, updatedAt, deletedAt',
            transactions:
                'clientUuid, transactionDate, type, estateUuid, harvestUuid, categorySlug, syncStatus, deletedAt',
            priceReferences: 'clientUuid, effectiveDate, isPublic, syncStatus, deletedAt',
            syncMeta: 'key',
        });
    }
}

export const localDb = new SawitLocalDb();
