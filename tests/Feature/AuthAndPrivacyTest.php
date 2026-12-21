<?php

namespace Tests\Feature;

use App\Models\Estate;
use App\Models\User;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthAndPrivacyTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_and_gets_personal_workspace_and_audit_log(): void
    {
        $response = $this->post('/register', [
            'name' => 'Hendra Sawit',
            'email' => 'hendra@sawit.test',
            'phone' => '081234567890',
            'region' => 'Riau',
            'password' => 'SawitAman123!',
            'password_confirmation' => 'SawitAman123!',
        ]);

        $response->assertRedirect('/');
        $this->assertAuthenticated();

        $user = User::where('email', 'hendra@sawit.test')->firstOrFail();
        $workspace = $user->primaryWorkspace();

        $this->assertNotNull($workspace);
        $this->assertSame('Riau', $workspace->default_region);
        $this->assertDatabaseHas('estates', ['workspace_id' => $workspace->id]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_user_id' => $user->id,
            'action' => 'auth.registered',
        ]);
    }

    public function test_user_can_login_and_logout(): void
    {
        $user = User::factory()->create([
            'email' => 'petani@sawit.test',
            'password' => 'Rahasia123!',
        ]);
        app(WorkspaceProvisioningService::class)->provisionForUser($user);

        $this->post('/login', [
            'email' => 'petani@sawit.test',
            'password' => 'SalahBanget',
        ])->assertSessionHasErrors('email');
        $this->assertGuest();

        $this->post('/login', [
            'email' => 'petani@sawit.test',
            'password' => 'Rahasia123!',
        ])->assertRedirect('/');
        $this->assertAuthenticatedAs($user);

        $this->post('/logout')->assertRedirect('/');
        $this->assertGuest();
    }

    public function test_uu_pdp_data_export_returns_only_authenticated_users_workspace_data(): void
    {
        $userA = User::factory()->create(['email' => 'a@sawit.test']);
        $wsA = app(WorkspaceProvisioningService::class)->provisionForUser($userA, 'Kebun User A');

        $userB = User::factory()->create(['email' => 'b@sawit.test']);
        $wsB = app(WorkspaceProvisioningService::class)->provisionForUser($userB, 'Kebun User B');
        Estate::create([
            'workspace_id' => $wsB->id,
            'name' => 'Kebun Rahasia B',
            'area_hectares' => 10,
            'is_active' => true,
        ]);

        $response = $this->actingAs($userA)->get('/settings/export-data');

        $response->assertOk();
        $response->assertHeader('content-type', 'application/json');
        $payload = $response->json();

        $this->assertSame('a@sawit.test', $payload['user']['email']);
        $this->assertSame($wsA->id, $payload['workspace']['id']);
        $this->assertStringNotContainsString('Kebun Rahasia B', $response->getContent());
    }

    public function test_uu_pdp_account_deletion_requires_valid_password_and_removes_owned_data(): void
    {
        $user = User::factory()->create(['password' => 'HapusAkun123!']);
        $workspace = app(WorkspaceProvisioningService::class)->provisionForUser($user);

        $this->actingAs($user)
            ->delete('/settings/account', ['password' => 'Salah123!'])
            ->assertSessionHasErrors('password');

        $this->assertDatabaseHas('users', ['id' => $user->id]);

        $this->actingAs($user)
            ->delete('/settings/account', ['password' => 'HapusAkun123!'])
            ->assertRedirect('/');

        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
        $this->assertDatabaseMissing('workspaces', ['id' => $workspace->id]);
    }
}
