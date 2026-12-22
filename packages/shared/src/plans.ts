export type PlanTier = 'free' | 'pro' | 'ram_business';

export interface PlanQuota {
    tier: PlanTier;
    label: string;
    priceMonthlyIdr: number;
    maxEstates: number;
    maxMembers: number;
}

export const PLAN_QUOTAS: Record<PlanTier, PlanQuota> = {
    free: {
        tier: 'free',
        label: 'Gratis Petani',
        priceMonthlyIdr: 0,
        maxEstates: 3,
        maxMembers: 2,
    },
    pro: {
        tier: 'pro',
        label: 'Pro Kebun',
        priceMonthlyIdr: 49000,
        maxEstates: 20,
        maxMembers: 10,
    },
    ram_business: {
        tier: 'ram_business',
        label: 'RAM & Koperasi',
        priceMonthlyIdr: 149000,
        maxEstates: 100,
        maxMembers: 50,
    },
};

export function getPlanQuota(tier: string | null | undefined): PlanQuota {
    if (tier === 'pro') return PLAN_QUOTAS.pro;
    if (tier === 'ram_business') return PLAN_QUOTAS.ram_business;
    return PLAN_QUOTAS.free;
}
