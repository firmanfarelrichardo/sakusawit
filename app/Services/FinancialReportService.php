<?php

namespace App\Services;

use App\Models\Estate;
use App\Models\HarvestRecord;
use App\Models\Transaction;
use App\Models\Workspace;
use Carbon\Carbon;

class FinancialReportService
{
    public function __construct(
        private readonly TbsCalculatorService $calculator,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function summarize(
        Workspace $workspace,
        ?string $from = null,
        ?string $to = null,
        ?int $estateId = null,
    ): array {
        $fromDate = $from ?: Carbon::now()->startOfYear()->toDateString();
        $toDate = $to ?: Carbon::now()->endOfMonth()->toDateString();

        $txQuery = Transaction::forWorkspace($workspace)
            ->with(['category', 'estate'])
            ->whereBetween('transaction_date', [$fromDate, $toDate]);

        $harvestQuery = HarvestRecord::forWorkspace($workspace)
            ->with('estate')
            ->whereBetween('harvest_date', [$fromDate, $toDate]);

        if ($estateId !== null) {
            $txQuery->where('estate_id', $estateId);
            $harvestQuery->where('estate_id', $estateId);
        }

        $transactions = $txQuery->orderBy('transaction_date')->get();
        $harvests = $harvestQuery->orderBy('harvest_date')->get();

        $totalIncome = (int) $transactions->where('type', 'income')->sum('amount_idr');
        $totalExpense = (int) $transactions->where('type', 'expense')->sum('amount_idr');
        $netProfit = $totalIncome - $totalExpense;

        $totalNetWeightKg = round((float) $harvests->sum('net_weight_kg'), 2);
        $totalHarvestGrossIdr = (int) $harvests->sum('gross_revenue_idr');

        $hppPerKg = $this->calculator->calculateHppPerKg($totalExpense, $totalNetWeightKg);
        $averagePricePerKg = $totalNetWeightKg > 0
            ? (int) round($totalHarvestGrossIdr / $totalNetWeightKg, 0, PHP_ROUND_HALF_UP)
            : null;
        $marginPerKg = ($averagePricePerKg !== null && $hppPerKg !== null)
            ? $averagePricePerKg - $hppPerKg
            : null;

        $estatesQuery = Estate::forWorkspace($workspace)->where('is_active', true);
        if ($estateId !== null) {
            $estatesQuery->where('id', $estateId);
        }
        $estates = $estatesQuery->orderBy('name')->get();
        $totalAreaHectares = round((float) $estates->sum('area_hectares'), 2);

        $yieldTonPerHectare = ($totalAreaHectares > 0 && $totalNetWeightKg > 0)
            ? round(($totalNetWeightKg / 1000) / $totalAreaHectares, 2)
            : null;

        // Monthly cashflow series
        $monthlyMap = [];
        foreach ($transactions as $tx) {
            $monthKey = Carbon::parse($tx->transaction_date)->format('Y-m');
            if (! isset($monthlyMap[$monthKey])) {
                $monthlyMap[$monthKey] = [
                    'month' => $monthKey,
                    'label' => Carbon::parse($monthKey.'-01')->translatedFormat('M Y'),
                    'income_idr' => 0,
                    'expense_idr' => 0,
                    'net_idr' => 0,
                ];
            }
            if ($tx->type === 'income') {
                $monthlyMap[$monthKey]['income_idr'] += $tx->amount_idr;
            } else {
                $monthlyMap[$monthKey]['expense_idr'] += $tx->amount_idr;
            }
            $monthlyMap[$monthKey]['net_idr'] = $monthlyMap[$monthKey]['income_idr'] - $monthlyMap[$monthKey]['expense_idr'];
        }
        ksort($monthlyMap);

        // Expense breakdown by category
        $expenseByCategory = $transactions
            ->where('type', 'expense')
            ->groupBy('category_id')
            ->map(function ($group) use ($totalExpense): array {
                $first = $group->first();
                $amount = (int) $group->sum('amount_idr');

                return [
                    'category_name' => $first->category?->name ?? 'Lainnya',
                    'group_name' => $first->category?->group_name ?? 'Lainnya',
                    'amount_idr' => $amount,
                    'share_percent' => $totalExpense > 0 ? round(($amount / $totalExpense) * 100, 1) : 0.0,
                ];
            })
            ->sortByDesc('amount_idr')
            ->values()
            ->all();

        // Estate breakdown
        $estateBreakdown = $estates->map(function (Estate $estate) use ($transactions, $harvests): array {
            $eIncome = (int) $transactions->where('estate_id', $estate->id)->where('type', 'income')->sum('amount_idr');
            $eExpense = (int) $transactions->where('estate_id', $estate->id)->where('type', 'expense')->sum('amount_idr');
            $eWeight = round((float) $harvests->where('estate_id', $estate->id)->sum('net_weight_kg'), 2);
            $eYield = ($estate->area_hectares > 0 && $eWeight > 0)
                ? round(($eWeight / 1000) / $estate->area_hectares, 2)
                : null;

            return [
                'id' => $estate->id,
                'name' => $estate->name,
                'area_hectares' => $estate->area_hectares,
                'net_weight_kg' => $eWeight,
                'yield_ton_per_hectare' => $eYield,
                'income_idr' => $eIncome,
                'expense_idr' => $eExpense,
                'net_profit_idr' => $eIncome - $eExpense,
                'hpp_per_kg' => $this->calculator->calculateHppPerKg($eExpense, $eWeight),
            ];
        })->values()->all();

        // Price trend from harvests
        $priceTrend = $harvests->map(fn (HarvestRecord $h): array => [
            'date' => $h->harvest_date->format('Y-m-d'),
            'price_per_kg' => $h->price_per_kg_snapshot,
            'net_weight_kg' => $h->net_weight_kg,
            'buyer_ram_name' => $h->buyer_ram_name,
        ])->values()->all();

        return [
            'from' => $fromDate,
            'to' => $toDate,
            'estate_id' => $estateId,
            'total_income_idr' => $totalIncome,
            'total_expense_idr' => $totalExpense,
            'net_profit_idr' => $netProfit,
            'total_net_weight_kg' => $totalNetWeightKg,
            'harvest_count' => $harvests->count(),
            'hpp_per_kg' => $hppPerKg,
            'average_price_per_kg' => $averagePricePerKg,
            'margin_per_kg' => $marginPerKg,
            'total_area_hectares' => $totalAreaHectares,
            'yield_ton_per_hectare' => $yieldTonPerHectare,
            'monthly_series' => array_values($monthlyMap),
            'expense_by_category' => $expenseByCategory,
            'estate_breakdown' => $estateBreakdown,
            'price_trend' => $priceTrend,
        ];
    }
}
