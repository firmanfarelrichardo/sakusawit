<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkspaceProvisioningTest extends TestCase
{
    use RefreshDatabase;

    public function test_provisioning_creates_personal_workspace_owner_estate_and_palm_oil_categories(): void
    {
        $user = User::factory()->create([
            'name' => 'Pak Budi Santoso',
            'email' => 'budi@sawit.test',
        ]);

        $workspace = app(WorkspaceProvisioningService::class)->provisionForUser(
            user: $user,
            workspaceName: 'Kebun Pak Budi',
            defaultRegion: 'Riau'
        );

        $this->assertSame('Kebun Pak Budi', $workspace->name);
        $this->assertSame('free', $workspace->plan_tier);
        $this->assertSame('Riau', $workspace->default_region);
        $this->assertSame($user->id, $workspace->owner_user_id);

        $this->assertDatabaseHas('workspace_members', [
            'workspace_id' => $workspace->id,
            'user_id' => $user->id,
            'role' => 'owner',
        ]);

        $this->assertDatabaseHas('estates', [
            'workspace_id' => $workspace->id,
            'name' => 'Kebun Utama',
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('transaction_categories', [
            'workspace_id' => $workspace->id,
            'type' => 'income',
            'slug' => 'penjualan-tbs',
            'is_system_default' => true,
        ]);

        $this->assertDatabaseHas('transaction_categories', [
            'workspace_id' => $workspace->id,
            'type' => 'expense',
            'slug' => 'upah-panen',
            'is_system_default' => true,
        ]);

        $this->assertDatabaseHas('transaction_categories', [
            'workspace_id' => $workspace->id,
            'type' => 'expense',
            'slug' => 'pupuk',
            'is_system_default' => true,
        ]);

        $this->assertSame($workspace->id, $user->fresh()->primaryWorkspace()->id);
    }

    public function test_provisioning_is_idempotent_for_user_who_already_owns_workspace(): void
    {
        $user = User::factory()->create();
        $service = app(WorkspaceProvisioningService::class);

        $first = $service->provisionForUser($user);
        $second = $service->provisionForUser($user);

        $this->assertSame($first->id, $second->id);
        $this->assertDatabaseCount('workspaces', 1);
    }
}
