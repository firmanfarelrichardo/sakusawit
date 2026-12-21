<?php

namespace Tests\Feature;

use App\Models\Estate;
use App\Models\User;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EstateManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_create_update_and_delete_own_estate(): void
    {
        $user = User::factory()->create();
        $workspace = app(WorkspaceProvisioningService::class)->provisionForUser($user);

        $this->actingAs($user)->post('/estates', [
            'name' => 'Blok Selatan',
            'area_hectares' => 3.5,
            'tree_count' => 450,
            'planting_year' => 2016,
            'location_label' => 'Desa Suka Maju, Kampar',
        ])->assertRedirect();

        $estate = Estate::where('workspace_id', $workspace->id)
            ->where('name', 'Blok Selatan')
            ->firstOrFail();

        $this->assertSame(3.5, $estate->area_hectares);
        $this->assertSame(450, $estate->tree_count);

        $this->actingAs($user)->put("/estates/{$estate->id}", [
            'name' => 'Blok Selatan Baru',
            'area_hectares' => 4.25,
            'tree_count' => 520,
            'planting_year' => 2016,
            'location_label' => 'Kampar',
        ])->assertRedirect();

        $this->assertDatabaseHas('estates', [
            'id' => $estate->id,
            'name' => 'Blok Selatan Baru',
        ]);

        $this->actingAs($user)->delete("/estates/{$estate->id}")->assertRedirect();
        $this->assertDatabaseMissing('estates', ['id' => $estate->id]);
    }

    public function test_rejects_negative_hectares(): void
    {
        $user = User::factory()->create();
        app(WorkspaceProvisioningService::class)->provisionForUser($user);

        $this->actingAs($user)->post('/estates', [
            'name' => 'Blok Invalid',
            'area_hectares' => -1.5,
        ])->assertSessionHasErrors('area_hectares');
    }

    public function test_prevents_cross_tenant_idor_on_estate_update_and_delete(): void
    {
        $userA = User::factory()->create();
        $wsA = app(WorkspaceProvisioningService::class)->provisionForUser($userA);
        $estateA = $wsA->estates()->firstOrFail();

        $userB = User::factory()->create();
        app(WorkspaceProvisioningService::class)->provisionForUser($userB);

        $this->actingAs($userB)->put("/estates/{$estateA->id}", [
            'name' => 'Dibajak User B',
            'area_hectares' => 99,
        ])->assertForbidden();

        $this->actingAs($userB)->delete("/estates/{$estateA->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('estates', [
            'id' => $estateA->id,
            'name' => 'Kebun Utama',
        ]);
    }
}
