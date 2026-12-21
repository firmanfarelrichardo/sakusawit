<?php

namespace App\Services;

use App\Data\TbsCalculationInput;
use App\Models\HarvestRecord;
use App\Models\TbsPriceReference;
use App\Models\Transaction;
use App\Models\TransactionCategory;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class HarvestRecorderService
{
    public function __construct(
        private readonly TbsCalculatorService $calculator,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function record(Workspace $workspace, User $user, array $data): HarvestRecord
    {
        $idempotencyKey = (string) ($data['idempotency_key'] ?? Str::uuid());

        $existing = HarvestRecord::forWorkspace($workspace)
            ->where('idempotency_key', $idempotencyKey)
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        $calc = $this->calculator->calculate(new TbsCalculationInput(
            grossWeightKg: (float) $data['gross_weight_kg'],
            tareWeightKg: (float) ($data['tare_weight_kg'] ?? 0),
            sortationPercent: (float) ($data['sortation_percent'] ?? 0),
            pricePerKg: (int) $data['price_per_kg'],
            bunchCount: isset($data['bunch_count']) && $data['bunch_count'] !== '' ? (int) $data['bunch_count'] : null,
            laborMode: (string) ($data['labor_mode'] ?? 'per_kg'),
            laborRate: (int) ($data['labor_rate'] ?? 0),
            langsirMode: (string) ($data['langsir_mode'] ?? 'per_kg'),
            langsirRate: (int) ($data['langsir_rate'] ?? 0),
            transportMode: (string) ($data['transport_mode'] ?? 'per_kg'),
            transportRate: (int) ($data['transport_rate'] ?? 0),
            otherDeductionIdr: (int) ($data['other_deduction_idr'] ?? 0),
        ));

        return DB::transaction(function () use ($workspace, $user, $data, $idempotencyKey, $calc): HarvestRecord {
            $harvestDate = (string) ($data['harvest_date'] ?? now()->toDateString());
            $estateId = isset($data['estate_id']) && $data['estate_id'] !== '' ? (int) $data['estate_id'] : null;
            $buyerRamName = isset($data['buyer_ram_name']) ? trim((string) $data['buyer_ram_name']) : null;
            $notes = isset($data['notes']) ? trim((string) $data['notes']) : null;

            $harvest = HarvestRecord::create([
                'workspace_id' => $workspace->id,
                'estate_id' => $estateId,
                'recorded_by_user_id' => $user->id,
                'idempotency_key' => $idempotencyKey,
                'harvest_date' => $harvestDate,
                'gross_weight_kg' => $calc->grossWeightKg,
                'tare_weight_kg' => $calc->tareWeightKg,
                'sortation_percent' => $calc->sortationPercent,
                'sortation_weight_kg' => $calc->sortationWeightKg,
                'net_weight_kg' => $calc->netWeightKg,
                'bunch_count' => $calc->bunchCount,
                'bjr_kg' => $calc->bjrKg,
                'price_per_kg_snapshot' => $calc->pricePerKgSnapshot,
                'gross_revenue_idr' => $calc->grossRevenueIdr,
                'harvest_labor_idr' => $calc->harvestLaborIdr,
                'langsir_idr' => $calc->langsirIdr,
                'transport_idr' => $calc->transportIdr,
                'other_deduction_idr' => $calc->otherDeductionIdr,
                'harvest_cost_total_idr' => $calc->harvestCostTotalIdr,
                'net_revenue_idr' => $calc->netRevenueIdr,
                'buyer_ram_name' => $buyerRamName ?: null,
                'notes' => $notes ?: null,
            ]);

            $categories = TransactionCategory::forWorkspace($workspace)
                ->get()
                ->keyBy('slug');

            $summaryLabel = number_format($calc->netWeightKg, 2, ',', '.').' kg @ Rp '.number_format($calc->pricePerKgSnapshot, 0, ',', '.');
            if ($buyerRamName) {
                $summaryLabel .= ' ('.$buyerRamName.')';
            }

            if ($calc->grossRevenueIdr > 0 && $categories->has('penjualan-tbs')) {
                Transaction::create([
                    'workspace_id' => $workspace->id,
                    'estate_id' => $estateId,
                    'harvest_record_id' => $harvest->id,
                    'category_id' => $categories['penjualan-tbs']->id,
                    'recorded_by_user_id' => $user->id,
                    'type' => 'income',
                    'amount_idr' => $calc->grossRevenueIdr,
                    'transaction_date' => $harvestDate,
                    'description' => 'Panen TBS: '.$summaryLabel,
                ]);
            }

            $expenseItems = [
                ['slug' => 'upah-panen', 'amount' => $calc->harvestLaborIdr, 'label' => 'Upah Panen TBS'],
                ['slug' => 'ongkos-langsir', 'amount' => $calc->langsirIdr, 'label' => 'Ongkos Langsir Panen'],
                ['slug' => 'muat-angkut', 'amount' => $calc->transportIdr, 'label' => 'Ongkos Muat & Angkut Panen'],
                ['slug' => 'potongan-lain-panen', 'amount' => $calc->otherDeductionIdr, 'label' => 'Potongan Lain / Kasbon Panen'],
            ];

            foreach ($expenseItems as $item) {
                if ($item['amount'] > 0 && $categories->has($item['slug'])) {
                    Transaction::create([
                        'workspace_id' => $workspace->id,
                        'estate_id' => $estateId,
                        'harvest_record_id' => $harvest->id,
                        'category_id' => $categories[$item['slug']]->id,
                        'recorded_by_user_id' => $user->id,
                        'type' => 'expense',
                        'amount_idr' => $item['amount'],
                        'transaction_date' => $harvestDate,
                        'description' => $item['label'].' ('.$summaryLabel.')',
                    ]);
                }
            }

            if ($calc->pricePerKgSnapshot > 0) {
                TbsPriceReference::create([
                    'workspace_id' => $workspace->id,
                    'province' => $workspace->default_region ?: 'Pribadi',
                    'buyer_name' => $buyerRamName ?: 'Harga Panen Pribadi',
                    'price_per_kg' => $calc->pricePerKgSnapshot,
                    'effective_date' => $harvestDate,
                    'notes' => 'Tercatat otomatis dari panen '.$summaryLabel,
                ]);
            }

            $this->auditLogger->log(
                action: 'harvest.recorded',
                actor: $user,
                workspace: $workspace,
                resourceType: 'harvest_record',
                resourceId: $harvest->id,
                metadata: [
                    'net_weight_kg' => $calc->netWeightKg,
                    'price_per_kg' => $calc->pricePerKgSnapshot,
                    'net_revenue_idr' => $calc->netRevenueIdr,
                ],
            );

            return $harvest;
        });
    }
}
