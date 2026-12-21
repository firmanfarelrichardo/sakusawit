<?php

namespace Tests\Feature;

use App\Models\HarvestRecord;
use App\Models\TbsPriceReference;
use App\Models\Transaction;
use App\Models\User;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class HarvestRecordingTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_can_access_public_calculator_without_login(): void
    {
        TbsPriceReference::create([
            'workspace_id' => null,
            'province' => 'Riau',
            'buyer_name' => 'Referensi Riau',
            'price_per_kg' => 3100,
            'effective_date' => now()->toDateString(),
        ]);

        $response = $this->get('/');

        $response->assertOk();
        $response->assertSee('Calculator\/Index', false);
        $response->assertSee('Referensi Riau');
    }

    public function test_recording_harvest_atomically_creates_income_and_expense_ledger_and_ignores_tampered_totals(): void
    {
        $user = User::factory()->create();
        $workspace = app(WorkspaceProvisioningService::class)->provisionForUser($user);
        $estate = $workspace->estates()->firstOrFail();

        $key = (string) Str::uuid();

        $response = $this->actingAs($user)->post('/harvests', [
            'idempotency_key' => $key,
            'estate_id' => $estate->id,
            'harvest_date' => '2026-12-20',
            'gross_weight_kg' => 1500,
            'tare_weight_kg' => 0,
            'sortation_percent' => 3,
            'price_per_kg' => 2850,
            'bunch_count' => 100,
            'labor_mode' => 'per_kg',
            'labor_rate' => 200,
            'langsir_mode' => 'per_kg',
            'langsir_rate' => 50,
            'transport_mode' => 'per_kg',
            'transport_rate' => 100,
            'other_deduction_idr' => 25000,
            'buyer_ram_name' => 'RAM Berkah Jaya',
            'notes' => 'Panen rotasi 2 Desember',
            // Tampered fields must be ignored by server
            'gross_revenue_idr' => 999999999,
            'net_revenue_idr' => 999999999,
        ]);

        $response->assertRedirect();

        $harvest = HarvestRecord::where('workspace_id', $workspace->id)->firstOrFail();
        $this->assertSame(1455.0, $harvest->net_weight_kg);
        $this->assertSame(2850, $harvest->price_per_kg_snapshot);
        $this->assertSame(4146750, $harvest->gross_revenue_idr);
        $this->assertSame(534250, $harvest->harvest_cost_total_idr);
        $this->assertSame(3612500, $harvest->net_revenue_idr);

        // 1 income + 4 itemized direct expenses = 5 linked transactions
        $this->assertSame(5, Transaction::where('harvest_record_id', $harvest->id)->count());
        $this->assertDatabaseHas('transactions', [
            'workspace_id' => $workspace->id,
            'harvest_record_id' => $harvest->id,
            'type' => 'income',
            'amount_idr' => 4146750,
        ]);
        $this->assertDatabaseHas('transactions', [
            'workspace_id' => $workspace->id,
            'harvest_record_id' => $harvest->id,
            'type' => 'expense',
            'amount_idr' => 291000,
        ]);
    }

    public function test_idempotency_key_prevents_duplicate_harvest_and_ledger_entries(): void
    {
        $user = User::factory()->create();
        $workspace = app(WorkspaceProvisioningService::class)->provisionForUser($user);
        $estate = $workspace->estates()->firstOrFail();
        $key = (string) Str::uuid();

        $payload = [
            'idempotency_key' => $key,
            'estate_id' => $estate->id,
            'harvest_date' => '2026-12-20',
            'gross_weight_kg' => 1000,
            'tare_weight_kg' => 0,
            'sortation_percent' => 0,
            'price_per_kg' => 3000,
            'labor_mode' => 'per_kg',
            'labor_rate' => 200,
        ];

        $this->actingAs($user)->post('/harvests', $payload)->assertRedirect();
        $this->actingAs($user)->post('/harvests', $payload)->assertRedirect();

        $this->assertSame(1, HarvestRecord::where('workspace_id', $workspace->id)->count());
        $this->assertSame(2, Transaction::where('workspace_id', $workspace->id)->count());
    }

    public function test_rejects_foreign_estate_id_across_tenants(): void
    {
        $userA = User::factory()->create();
        $wsA = app(WorkspaceProvisioningService::class)->provisionForUser($userA);
        $estateA = $wsA->estates()->firstOrFail();

        $userB = User::factory()->create();
        app(WorkspaceProvisioningService::class)->provisionForUser($userB);

        $this->actingAs($userB)->post('/harvests', [
            'idempotency_key' => (string) Str::uuid(),
            'estate_id' => $estateA->id,
            'harvest_date' => '2026-12-20',
            'gross_weight_kg' => 1000,
            'price_per_kg' => 3000,
        ])->assertSessionHasErrors('estate_id');

        $this->assertDatabaseCount('harvest_records', 0);
    }

    public function test_price_reference_changes_never_mutate_historical_harvest_snapshot(): void
    {
        $user = User::factory()->create();
        $workspace = app(WorkspaceProvisioningService::class)->provisionForUser($user);
        $estate = $workspace->estates()->firstOrFail();

        $ref = TbsPriceReference::create([
            'workspace_id' => $workspace->id,
            'province' => 'Riau',
            'buyer_name' => 'RAM Mandiri',
            'price_per_kg' => 2800,
            'effective_date' => '2026-12-15',
        ]);

        $this->actingAs($user)->post('/harvests', [
            'idempotency_key' => (string) Str::uuid(),
            'estate_id' => $estate->id,
            'harvest_date' => '2026-12-15',
            'gross_weight_kg' => 1000,
            'price_per_kg' => $ref->price_per_kg,
        ])->assertRedirect();

        // Update reference price next week
        $ref->update(['price_per_kg' => 3500]);

        $harvest = HarvestRecord::where('workspace_id', $workspace->id)->firstOrFail();
        $this->assertSame(2800, $harvest->price_per_kg_snapshot);
        $this->assertSame(2800000, $harvest->gross_revenue_idr);
    }

    public function test_deleting_harvest_cascades_transactions_and_blocks_other_tenants(): void
    {
        $userA = User::factory()->create();
        $wsA = app(WorkspaceProvisioningService::class)->provisionForUser($userA);
        $estateA = $wsA->estates()->firstOrFail();

        $this->actingAs($userA)->post('/harvests', [
            'idempotency_key' => (string) Str::uuid(),
            'estate_id' => $estateA->id,
            'harvest_date' => '2026-12-20',
            'gross_weight_kg' => 500,
            'price_per_kg' => 3000,
        ])->assertRedirect();

        $harvest = HarvestRecord::firstOrFail();

        $userB = User::factory()->create();
        app(WorkspaceProvisioningService::class)->provisionForUser($userB);

        $this->actingAs($userB)->delete("/harvests/{$harvest->id}")->assertForbidden();
        $this->assertDatabaseHas('harvest_records', ['id' => $harvest->id]);

        $this->actingAs($userA)->delete("/harvests/{$harvest->id}")->assertRedirect();
        $this->assertDatabaseMissing('harvest_records', ['id' => $harvest->id]);
        $this->assertDatabaseCount('transactions', 0);
    }
}
