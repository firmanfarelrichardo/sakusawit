export interface AuthUserDto {
    id: number;
    name: string;
    email: string;
    phone: string | null;
}

export type WorkspaceRole = 'owner' | 'manager' | 'foreman';

export interface WorkspaceDto {
    id: number;
    clientUuid: string;
    name: string;
    planTier: string;
    defaultRegion: string | null;
    role?: WorkspaceRole;
}

export interface WorkspaceMemberDto {
    id: number;
    userId: number;
    name: string;
    email: string;
    phone: string | null;
    role: WorkspaceRole;
    createdAt: string;
}

export interface ReceiptAttachmentDto {
    clientUuid: string;
    harvestUuid: string | null;
    storageKey: string;
    mimeType: 'image/jpeg' | 'image/webp';
    sizeBytes: number;
    createdAt: string;
}

export interface AuthSessionDto {
    accessToken: string;
    refreshToken?: string;
    user: AuthUserDto;
    workspace: WorkspaceDto;
}

export interface EstateDto {
    clientUuid: string;
    name: string;
    areaHectares: number;
    treeCount: number | null;
    plantingYear: number | null;
    locationLabel: string | null;
    isActive: boolean;
    updatedAt: string;
    deletedAt: string | null;
}

export interface TransactionCategoryDto {
    clientUuid: string;
    type: 'income' | 'expense';
    groupName: string;
    name: string;
    slug: string;
    isSystemDefault: boolean;
    updatedAt: string;
    deletedAt: string | null;
}

export interface HarvestRecordDto {
    clientUuid: string;
    idempotencyKey: string;
    estateUuid: string | null;
    harvestDate: string;
    grossWeightKg: number;
    tareWeightKg: number;
    sortationPercent: number;
    sortationWeightKg: number;
    netWeightKg: number;
    bunchCount: number | null;
    bjrKg: number | null;
    pricePerKgSnapshot: number;
    grossRevenueIdr: number;
    harvestLaborIdr: number;
    langsirIdr: number;
    transportIdr: number;
    otherDeductionIdr: number;
    harvestCostTotalIdr: number;
    netRevenueIdr: number;
    laborMode: 'per_kg' | 'per_bunch' | 'flat';
    laborRate: number;
    langsirMode: 'per_kg' | 'flat';
    langsirRate: number;
    transportMode: 'per_kg' | 'flat';
    transportRate: number;
    buyerRamName: string | null;
    notes: string | null;
    updatedAt: string;
    deletedAt: string | null;
}

export interface TransactionDto {
    clientUuid: string;
    idempotencyKey: string | null;
    estateUuid: string | null;
    harvestUuid: string | null;
    categorySlug: string;
    type: 'income' | 'expense';
    amountIdr: number;
    transactionDate: string;
    description: string | null;
    updatedAt: string;
    deletedAt: string | null;
}

export interface TbsPriceReferenceDto {
    clientUuid: string;
    isPublic: boolean;
    province: string;
    regency: string | null;
    buyerName: string | null;
    treeAgeYears: number | null;
    pricePerKg: number;
    effectiveDate: string;
    notes: string | null;
    updatedAt: string;
    deletedAt: string | null;
}

export interface SyncPullResponseDto {
    serverTimestamp: string;
    estates: EstateDto[];
    categories: TransactionCategoryDto[];
    harvests: HarvestRecordDto[];
    transactions: TransactionDto[];
    priceReferences: TbsPriceReferenceDto[];
}

export interface SyncPushResponseDto {
    serverTimestamp: string;
    accepted: {
        estates: string[];
        categories?: string[];
        harvests: string[];
        transactions: string[];
        priceReferences: string[];
    };
}

export interface FinancialReportDto {
    from: string;
    to: string;
    estateUuid: string | null;
    totalIncomeIdr: number;
    totalExpenseIdr: number;
    netProfitIdr: number;
    totalNetWeightKg: number;
    harvestCount: number;
    hppPerKg: number | null;
    averagePricePerKg: number | null;
    marginPerKg: number | null;
    totalAreaHectares: number;
    yieldTonPerHectare: number | null;
    monthlySeries: Array<{
        month: string;
        label: string;
        incomeIdr: number;
        expenseIdr: number;
        netIdr: number;
    }>;
    expenseByCategory: Array<{
        categorySlug: string;
        categoryName: string;
        groupName: string;
        amountIdr: number;
        sharePercent: number;
    }>;
    estateBreakdown: Array<{
        clientUuid: string;
        name: string;
        areaHectares: number;
        netWeightKg: number;
        yieldTonPerHectare: number | null;
        incomeIdr: number;
        expenseIdr: number;
        netProfitIdr: number;
        hppPerKg: number | null;
    }>;
}
