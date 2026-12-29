import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const registerSchema = z.object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
    email: z.string().trim().toLowerCase().email('Email tidak valid').max(150),
    phone: z.string().trim().max(30).optional().nullable().or(z.literal('')),
    region: z.string().trim().max(100).optional().nullable(),
    password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(128),
});

export const loginSchema = z.object({
    email: z.string().trim().toLowerCase().email('Email tidak valid'),
    password: z.string().min(1, 'Kata sandi wajib diisi'),
});

export const refreshTokenSchema = z.object({
    refreshToken: z.string().trim().min(32, 'Refresh token tidak valid').max(256),
});

export const updateProfileSchema = z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().max(30).optional().nullable().or(z.literal('')),
    workspaceName: z.string().trim().min(2).max(120).optional(),
    defaultRegion: z.string().trim().max(100).optional().nullable(),
});

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Kata sandi lama wajib diisi'),
    newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter').max(128),
});

export const deleteAccountSchema = z.object({
    password: z.string().min(1, 'Kata sandi wajib diisi'),
});

export const inviteMemberSchema = z.object({
    email: z.string().trim().toLowerCase().email('Email tidak valid').max(150),
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100).optional(),
    phone: z.string().trim().max(30).optional().nullable().or(z.literal('')),
    password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(128).optional(),
    role: z.enum(['manager', 'foreman']),
});

export const updateMemberRoleSchema = z.object({
    role: z.enum(['manager', 'foreman']),
});

export const receiptAttachmentUploadSchema = z.object({
    harvestUuid: z.string().uuid().optional().nullable(),
    mimeType: z.enum(['image/jpeg', 'image/webp']),
    base64Data: z.string().min(16, 'Data foto tidak valid').max(450000, 'Ukuran foto melebihi batas 300 KB'),
});

export const billingCheckoutSchema = z.object({
    targetPlan: z.enum(['pro', 'ram_business']),
    provider: z.enum(['qris', 'midtrans', 'xendit']),
});

export const billingWebhookSchema = z.object({
    eventId: z.string().trim().min(8).max(128),
    workspaceUuid: z.string().uuid(),
    provider: z.enum(['qris', 'midtrans', 'xendit']),
    targetPlan: z.enum(['pro', 'ram_business']),
    amountIdr: z.coerce.number().int().min(1),
    status: z.enum(['paid', 'expired', 'failed']),
    timestamp: z.coerce.number().int().positive(),
});

export const estateInputSchema = z.object({
    clientUuid: z.string().uuid().optional(),
    name: z.string().trim().min(1, 'Nama kebun wajib diisi').max(120),
    areaHectares: z.coerce.number().min(0, 'Luas lahan tidak boleh negatif').max(100000),
    treeCount: z.coerce.number().int().min(0).max(10000000).optional().nullable(),
    plantingYear: z.coerce.number().int().min(1960).max(2100).optional().nullable(),
    locationLabel: z.string().trim().max(160).optional().nullable(),
    isActive: z.boolean().optional(),
});

export const harvestInputSchema = z.object({
    clientUuid: z.string().uuid().optional(),
    idempotencyKey: z.string().trim().min(8).max(64).optional(),
    estateUuid: z.string().uuid().optional().nullable(),
    harvestDate: z.string().regex(isoDateRegex, 'Format tanggal harus YYYY-MM-DD'),
    grossWeightKg: z.coerce.number().positive('Berat kotor harus lebih dari 0').max(10000000),
    tareWeightKg: z.coerce.number().min(0).max(10000000).optional().default(0),
    sortationPercent: z.coerce.number().min(0).max(100).optional().default(0),
    pricePerKg: z.coerce.number().int().min(0).max(1000000),
    bunchCount: z.coerce.number().int().min(0).max(1000000).optional().nullable(),
    laborMode: z.enum(['per_kg', 'per_bunch', 'flat']).optional().default('per_kg'),
    laborRate: z.coerce.number().int().min(0).max(1000000000).optional().default(0),
    langsirMode: z.enum(['per_kg', 'flat']).optional().default('per_kg'),
    langsirRate: z.coerce.number().int().min(0).max(1000000000).optional().default(0),
    transportMode: z.enum(['per_kg', 'flat']).optional().default('per_kg'),
    transportRate: z.coerce.number().int().min(0).max(1000000000).optional().default(0),
    otherDeductionIdr: z.coerce.number().int().min(0).max(10000000000).optional().default(0),
    buyerRamName: z.string().trim().max(120).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
});

export const transactionInputSchema = z.object({
    clientUuid: z.string().uuid().optional(),
    idempotencyKey: z.string().trim().min(8).max(64).optional().nullable(),
    estateUuid: z.string().uuid().optional().nullable(),
    categorySlug: z.string().trim().min(1).max(100),
    type: z.enum(['income', 'expense']),
    amountIdr: z.coerce.number().int().min(1, 'Nominal harus lebih dari 0').max(100000000000),
    transactionDate: z.string().regex(isoDateRegex, 'Format tanggal harus YYYY-MM-DD'),
    description: z.string().trim().max(1000).optional().nullable(),
});

export const categoryInputSchema = z.object({
    clientUuid: z.string().uuid().optional(),
    type: z.enum(['income', 'expense']),
    groupName: z.string().trim().min(1, 'Kelompok kategori wajib diisi').max(60).optional().default('Kategori Pribadi'),
    name: z.string().trim().min(2, 'Nama kategori minimal 2 karakter').max(80),
    slug: z
        .string()
        .trim()
        .min(1)
        .max(100)
        .regex(/^[a-z0-9-]+$/, 'Slug kategori hanya boleh huruf kecil, angka, dan tanda hubung')
        .optional(),
});

export const priceReferenceInputSchema = z.object({
    clientUuid: z.string().uuid().optional(),
    province: z.string().trim().min(1).max(80),
    regency: z.string().trim().max(100).optional().nullable(),
    buyerName: z.string().trim().min(1).max(120),
    treeAgeYears: z.coerce.number().int().min(1).max(40).optional().nullable(),
    pricePerKg: z.coerce.number().int().min(1).max(1000000),
    effectiveDate: z.string().regex(isoDateRegex, 'Format tanggal harus YYYY-MM-DD'),
    notes: z.string().trim().max(255).optional().nullable(),
});

export const syncEstateItemSchema = estateInputSchema.extend({
    clientUuid: z.string().uuid(),
    updatedAt: z.string().datetime().optional(),
    deletedAt: z.string().datetime().nullable().optional(),
});

export const syncHarvestItemSchema = harvestInputSchema.extend({
    clientUuid: z.string().uuid(),
    idempotencyKey: z.string().trim().min(8).max(64),
    updatedAt: z.string().datetime().optional(),
    deletedAt: z.string().datetime().nullable().optional(),
});

export const syncTransactionItemSchema = transactionInputSchema.extend({
    clientUuid: z.string().uuid(),
    harvestUuid: z.string().uuid().nullable().optional(),
    updatedAt: z.string().datetime().optional(),
    deletedAt: z.string().datetime().nullable().optional(),
});

export const syncPriceRefItemSchema = priceReferenceInputSchema.extend({
    clientUuid: z.string().uuid(),
    updatedAt: z.string().datetime().optional(),
    deletedAt: z.string().datetime().nullable().optional(),
});

export const syncCategoryItemSchema = categoryInputSchema.extend({
    clientUuid: z.string().uuid(),
    slug: z
        .string()
        .trim()
        .min(1)
        .max(100)
        .regex(/^[a-z0-9-]+$/),
    updatedAt: z.string().datetime().optional(),
    deletedAt: z.string().datetime().nullable().optional(),
});

export const syncPushSchema = z.object({
    estates: z.array(syncEstateItemSchema).max(200).optional().default([]),
    categories: z.array(syncCategoryItemSchema).max(200).optional().default([]),
    harvests: z.array(syncHarvestItemSchema).max(200).optional().default([]),
    transactions: z.array(syncTransactionItemSchema).max(500).optional().default([]),
    priceReferences: z.array(syncPriceRefItemSchema).max(200).optional().default([]),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type ReceiptAttachmentUploadInput = z.infer<typeof receiptAttachmentUploadSchema>;
export type BillingCheckoutInput = z.infer<typeof billingCheckoutSchema>;
export type BillingWebhookInput = z.infer<typeof billingWebhookSchema>;
export type EstateInput = z.infer<typeof estateInputSchema>;
export type HarvestInput = z.infer<typeof harvestInputSchema>;
export type TransactionInput = z.infer<typeof transactionInputSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type PriceReferenceInput = z.infer<typeof priceReferenceInputSchema>;
export type SyncPushPayload = z.infer<typeof syncPushSchema>;
