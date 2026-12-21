<?php

namespace Tests\Feature;

use App\Models\Transaction;
use App\Models\TransactionCategory;
use App\Models\User;
use App\Services\FinancialReportService;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CashflowAndReportTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_record_manual_income_and_expense_and_blocks_foreign_category(): void
    {
        $userA = User::factory()->create();
        $wsA = app(WorkspaceProvisioningService::class)->provisionForUser($userA);
        $estateA = $wsA->estates()->firstOrFail();
        $pupukCatA = TransactionCategory::forWorkspace($wsA)->where('slug', 'pupuk')->firstOrFail();

        $userB = User::factory()->create();
        $wsB = app(WorkspaceProvisioningService::class)->provisionForUser($userB);
        $pupukCatB = TransactionCategory::forWorkspace($wsB)->where('slug', 'pupuk')->firstOrFail();

        // Valid manual expense
        $this->actingAs($userA)->post('/transactions', [
            'estate_id' => $estateA->id,
            'category_id' => $pupukCatA->id,
            'type' => 'expense',
            'amount_idr' => 1200000,
            'transaction_date' => '2026-12-18',
            'description' => 'Beli 4 karung NPK Mutiara',
        ])->assertRedirect();

        $this->assertDatabaseHas('transactions', [
            'workspace_id' => $wsA->id,
            'amount_idr' => 1200000,
            'type' => 'expense',
        ]);

        // Cross-tenant category IDOR must fail validation
        $this->actingAs($userA)->post('/transactions', [
            'estate_id' => $estateA->id,
            'category_id' => $pupukCatB->id,
            'type' => 'expense',
            'amount_idr' => 500000,
            'transaction_date' => '2026-12-18',
        ])->assertSessionHasErrors('category_id');

        // Cross-tenant delete must return 403
        $txA = Transaction::where('workspace_id', $wsA->id)->firstOrFail();
        $this->actingAs($userB)->delete("/transactions/{$txA->id}")->assertForbidden();
    }

    public function test_financial_report_calculates_profit_hpp_and_csv_export_stays_tenant_isolated(): void
    {
        $userA = User::factory()->create();
        $wsA = app(WorkspaceProvisioningService::class)->provisionForUser($userA);
        $estateA = $wsA->estates()->firstOrFail(); // 2.00 Ha
        $pupukCatA = TransactionCategory::forWorkspace($wsA)->where('slug', 'pupuk')->firstOrFail();

        // Record 2,000 kg harvest @ Rp 3,000 = Rp 6,000,000 gross, labor Rp 200/kg = Rp 400,000
        $this->actingAs($userA)->post('/harvests', [
            'idempotency_key' => (string) Str::uuid(),
            'estate_id' => $estateA->id,
            'harvest_date' => '2026-12-10',
            'gross_weight_kg' => 2000,
            'price_per_kg' => 3000,
            'labor_mode' => 'per_kg',
            'labor_rate' => 200,
        ])->assertRedirect();

        // Add fertilizer expense Rp 2,500,000 -> total expense = Rp 2,900,000 -> HPP = 2,900,000 / 2,000 = Rp 1,450/kg
        $this->actingAs($userA)->post('/transactions', [
            'estate_id' => $estateA->id,
            'category_id' => $pupukCatA->id,
            'type' => 'expense',
            'amount_idr' => 2500000,
            'transaction_date' => '2026-12-12',
            'description' => 'Pupuk NPK Semester 2',
        ])->assertRedirect();

        // Add another tenant with secret transaction
        $userB = User::factory()->create();
        $wsB = app(WorkspaceProvisioningService::class)->provisionForUser($userB);
        $catB = TransactionCategory::forWorkspace($wsB)->where('slug', 'pupuk')->firstOrFail();
        $this->actingAs($userB)->post('/transactions', [
            'category_id' => $catB->id,
            'type' => 'expense',
            'amount_idr' => 9999999,
            'transaction_date' => '2026-12-12',
            'description' => 'RAHASIA TENANT B',
        ])->assertRedirect();

        $summary = app(FinancialReportService::class)->summarize($wsA, '2026-12-01', '2026-12-31');

        $this->assertSame(6000000, $summary['total_income_idr']);
        $this->assertSame(2900000, $summary['total_expense_idr']);
        $this->assertSame(3100000, $summary['net_profit_idr']);
        $this->assertSame(2000.0, $summary['total_net_weight_kg']);
        $this->assertSame(1450, $summary['hpp_per_kg']);
        $this->assertSame(3000, $summary['average_price_per_kg']);
        $this->assertSame(1550, $summary['margin_per_kg']);
        $this->assertSame(1.0, $summary['yield_ton_per_hectare']);

        // CSV Export isolation check
        $csvResponse = $this->actingAs($userA)->get('/reports/export.csv?from=2026-12-01&to=2026-12-31');
        $csvResponse->assertOk();
        $csvBody = $csvResponse->streamedContent();
        $this->assertStringContainsString('Pupuk NPK Semester 2', $csvBody);
        $this->assertStringNotContainsString('RAHASIA TENANT B', $csvBody);
    }

    public function test_user_can_store_personal_price_reference_in_workspace(): void
    {
        $user = User::factory()->create();
        $workspace = app(WorkspaceProvisioningService::class)->provisionForUser($user);

        $this->actingAs($user)->post('/price-references', [
            'province' => 'Riau',
            'regency' => 'Kampar',
            'buyer_name' => 'RAM Makmur',
            'price_per_kg' => 3120,
            'effective_date' => '2026-12-21',
            'notes' => 'Potongan wajib 3%',
        ])->assertRedirect();

        $this->assertDatabaseHas('tbs_price_references', [
            'workspace_id' => $workspace->id,
            'buyer_name' => 'RAM Makmur',
            'price_per_kg' => 3120,
        ]);
    }
}
