<?php

namespace App\Http\Controllers;

use App\Models\Estate;
use App\Models\HarvestRecord;
use App\Models\TbsPriceReference;
use App\Models\Transaction;
use App\Services\AuditLogger;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AccountPrivacyController extends Controller
{
    public function index(Request $request, WorkspaceProvisioningService $provisioning): Response
    {
        $user = $request->user();
        $workspace = $provisioning->provisionForUser($user);

        return Inertia::render('Settings/Index', [
            'stats' => [
                'estates_count' => Estate::forWorkspace($workspace)->count(),
                'harvests_count' => HarvestRecord::forWorkspace($workspace)->count(),
                'transactions_count' => Transaction::forWorkspace($workspace)->count(),
            ],
        ]);
    }

    public function updateProfile(Request $request, WorkspaceProvisioningService $provisioning): RedirectResponse
    {
        $user = $request->user();
        $workspace = $provisioning->provisionForUser($user);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:30', 'unique:users,phone,'.$user->id],
            'workspace_name' => ['required', 'string', 'max:120'],
            'default_region' => ['nullable', 'string', 'max:100'],
        ]);

        $user->update([
            'name' => $validated['name'],
            'phone' => $validated['phone'] ?: null,
        ]);

        $workspace->update([
            'name' => $validated['workspace_name'],
            'default_region' => $validated['default_region'] ?: null,
        ]);

        return back()->with('success', 'Profil & informasi kebun diperbarui.');
    }

    public function exportData(
        Request $request,
        WorkspaceProvisioningService $provisioning,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $user = $request->user();
        $workspace = $provisioning->provisionForUser($user);

        $auditLogger->log(
            action: 'privacy.exported',
            actor: $user,
            workspace: $workspace,
            resourceType: 'user',
            resourceId: $user->id,
            request: $request,
        );

        $payload = [
            'exported_at' => now()->toIso8601String(),
            'compliance_note' => 'Ekspor data subjek sesuai hak akses UU PDP No. 27/2022.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'created_at' => $user->created_at?->toIso8601String(),
            ],
            'workspace' => $workspace->only(['id', 'name', 'plan_tier', 'default_region', 'created_at']),
            'estates' => Estate::forWorkspace($workspace)->get()->toArray(),
            'harvest_records' => HarvestRecord::forWorkspace($workspace)->orderByDesc('harvest_date')->get()->toArray(),
            'transactions' => Transaction::forWorkspace($workspace)->with('category:id,name,type')->orderByDesc('transaction_date')->get()->toArray(),
            'personal_price_references' => TbsPriceReference::where('workspace_id', $workspace->id)->orderByDesc('effective_date')->get()->toArray(),
        ];

        return response()->json($payload, 200, [
            'Content-Disposition' => 'attachment; filename="sawitkalkulator-data-'.now()->format('Ymd').'.json"',
        ]);
    }

    public function destroyAccount(Request $request, AuditLogger $auditLogger): RedirectResponse
    {
        $validated = $request->validate([
            'password' => ['required', 'string'],
        ]);

        $user = $request->user();

        if (! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages([
                'password' => 'Kata sandi tidak sesuai.',
            ]);
        }

        $auditLogger->log(
            action: 'privacy.account_deleted',
            actor: $user,
            workspace: $user->primaryWorkspace(),
            resourceType: 'user',
            resourceId: $user->id,
            request: $request,
        );

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        DB::transaction(function () use ($user): void {
            $user->ownedWorkspaces()->delete();
            $user->delete();
        });

        return redirect('/')->with('success', 'Akun dan seluruh data kebun Anda telah dihapus permanen.');
    }
}
