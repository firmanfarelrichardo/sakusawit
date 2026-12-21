<?php

namespace App\Http\Controllers;

use App\Models\HarvestRecord;
use App\Services\AuditLogger;
use App\Services\HarvestRecorderService;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class HarvestController extends Controller
{
    public function store(
        Request $request,
        WorkspaceProvisioningService $provisioning,
        HarvestRecorderService $recorder,
    ): RedirectResponse {
        $user = $request->user();
        $workspace = $provisioning->provisionForUser($user);

        $validated = $request->validate([
            'idempotency_key' => ['nullable', 'string', 'max:64'],
            'estate_id' => [
                'nullable',
                'integer',
                Rule::exists('estates', 'id')->where('workspace_id', $workspace->id),
            ],
            'harvest_date' => ['required', 'date'],
            'gross_weight_kg' => ['required', 'numeric', 'min:0.01', 'max:10000000'],
            'tare_weight_kg' => ['nullable', 'numeric', 'min:0', 'max:10000000'],
            'sortation_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'price_per_kg' => ['required', 'integer', 'min:0', 'max:1000000'],
            'bunch_count' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'labor_mode' => ['nullable', Rule::in(['per_kg', 'per_bunch', 'flat'])],
            'labor_rate' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'langsir_mode' => ['nullable', Rule::in(['per_kg', 'flat'])],
            'langsir_rate' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'transport_mode' => ['nullable', Rule::in(['per_kg', 'flat'])],
            'transport_rate' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'other_deduction_idr' => ['nullable', 'integer', 'min:0', 'max:10000000000'],
            'buyer_ram_name' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $recorder->record($workspace, $user, $validated);

        return back()->with('success', 'Hasil panen & rincian biaya berhasil disimpan ke Buku Kas.');
    }

    public function destroy(
        Request $request,
        HarvestRecord $harvest,
        WorkspaceProvisioningService $provisioning,
        AuditLogger $auditLogger,
    ): RedirectResponse {
        $workspace = $provisioning->provisionForUser($request->user());
        abort_unless($harvest->workspace_id === $workspace->id, 403);

        $auditLogger->log(
            action: 'harvest.deleted',
            actor: $request->user(),
            workspace: $workspace,
            resourceType: 'harvest_record',
            resourceId: $harvest->id,
            metadata: ['net_revenue_idr' => $harvest->net_revenue_idr],
            request: $request,
        );

        $harvest->delete();

        return back()->with('success', 'Catatan panen beserta entri kas terkait telah dihapus.');
    }
}
