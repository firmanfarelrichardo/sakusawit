export interface AuthUser {
    id: number;
    name: string;
    email: string;
    phone: string | null;
}

export interface WorkspaceInfo {
    id: number;
    name: string;
    plan_tier: string;
    default_region: string | null;
}

export interface SharedPageProps {
    auth: {
        user: AuthUser | null;
        workspace: WorkspaceInfo | null;
    };
    flash: {
        success: string | null;
        error: string | null;
    };
    [key: string]: unknown;
}

export interface Estate {
    id: number;
    name: string;
    area_hectares: number;
    tree_count?: number | null;
    planting_year?: number | null;
    location_label?: string | null;
    is_active?: boolean;
    harvest_records_count?: number;
    harvest_records_sum_net_weight_kg?: number | string | null;
    harvest_records_sum_net_revenue_idr?: number | string | null;
}

export interface TbsPriceReference {
    id: number;
    workspace_id: number | null;
    province: string;
    regency: string | null;
    buyer_name: string | null;
    tree_age_years: number | null;
    price_per_kg: number;
    effective_date: string;
    notes: string | null;
}

export interface HarvestRecord {
    id: number;
    estate_id: number | null;
    estate?: { id: number; name: string } | null;
    harvest_date: string;
    gross_weight_kg: number;
    tare_weight_kg: number;
    sortation_percent: number;
    sortation_weight_kg: number;
    net_weight_kg: number;
    bunch_count: number | null;
    bjr_kg: number | null;
    price_per_kg_snapshot: number;
    gross_revenue_idr: number;
    harvest_labor_idr: number;
    langsir_idr: number;
    transport_idr: number;
    other_deduction_idr: number;
    harvest_cost_total_idr: number;
    net_revenue_idr: number;
    buyer_ram_name: string | null;
    notes: string | null;
}

export interface TransactionCategory {
    id: number;
    type: 'income' | 'expense';
    group_name: string;
    name: string;
    slug: string;
}

export interface TransactionItem {
    id: number;
    estate_id: number | null;
    harvest_record_id: number | null;
    category_id: number;
    type: 'income' | 'expense';
    amount_idr: number;
    transaction_date: string;
    description: string | null;
    category?: {
        id: number;
        name: string;
        group_name: string;
        type: 'income' | 'expense';
        slug: string;
    } | null;
    estate?: {
        id: number;
        name: string;
    } | null;
}

export interface FinancialReport {
    from: string;
    to: string;
    estate_id: number | null;
    total_income_idr: number;
    total_expense_idr: number;
    net_profit_idr: number;
    total_net_weight_kg: number;
    harvest_count: number;
    hpp_per_kg: number | null;
    average_price_per_kg: number | null;
    margin_per_kg: number | null;
    total_area_hectares: number;
    yield_ton_per_hectare: number | null;
    monthly_series: Array<{
        month: string;
        label: string;
        income_idr: number;
        expense_idr: number;
        net_idr: number;
    }>;
    expense_by_category: Array<{
        category_name: string;
        group_name: string;
        amount_idr: number;
        share_percent: number;
    }>;
    estate_breakdown: Array<{
        id: number;
        name: string;
        area_hectares: number;
        net_weight_kg: number;
        yield_ton_per_hectare: number | null;
        income_idr: number;
        expense_idr: number;
        net_profit_idr: number;
        hpp_per_kg: number | null;
    }>;
    price_trend: Array<{
        date: string;
        price_per_kg: number;
        net_weight_kg: number;
        buyer_ram_name: string | null;
    }>;
}
