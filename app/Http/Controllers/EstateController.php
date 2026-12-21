<?php

namespace App\Http\Controllers;

use App\Models\Estate;
use App\Services\AuditLogger;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class EstateController extends Controller
{
    public function index(Request $request, WorkspaceProvisioningService $provisioning): Response
    {
        $workspace = $provisioning->provisionForUser($request->user());

        $estates = Estate::forWorkspace($workspace)
            ->withSum('harvestRecords', 'net_weight_kg')
            ->withSum('harvestRecords', 'net_revenue_idr')
            ->withCount('harvestRecords')
            ->orderBy('name')
            ->get();

        return Inertia::render('Estates/Index', [
            'estates' => $estates,
        ]);
    }

    public function store(Request $request, WorkspaceProvisioningService $provisioning): RedirectResponse
    {
        $workspace = $provisioning->provisionForUser($request->user());

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'area_hectares' => ['required', 'numeric', 'min:0', 'max:100000'],
            'tree_count' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'planting_year' => ['nullable', 'integer', 'min:1960', 'max:2100'],
            'location_label' => ['nullable', 'string', 'max:160'],
        ]);

        Estate::create([
            'workspace_id' => $workspace->id,
            'name' => $validated['name'],
            'area_hectares' => $validated['area_hectares'],
            'tree_count' => $validated['tree_count'] ?? null,
            'planting_year' => $validated['planting_year'] ?? null,
            'location_label' => $validated['location_label'] ?? null,
            'is_active' => true,
        ]);

        return back()->with('success', 'Kebun baru berhasil ditambahkan.');
    }

    public function update(
        Request $request,
        Estate $estate,
        WorkspaceProvisioningService $provisioning,
    ): RedirectResponse {
        $workspace = $provisioning->provisionForUser($request->user());
        abort_unless($estate->workspace_id === $workspace->id, 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'area_hectares' => ['required', 'numeric', 'min:0', 'max:100000'],
            'tree_count' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'planting_year' => ['nullable', 'integer', 'min:1960', 'max:2100'],
            'location_label' => ['nullable', 'string', 'max:160'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $estate->update([
            'name' => $validated['name'],
            'area_hectares' => $validated['area_hectares'],
            'tree_count' => $validated['tree_count'] ?? null,
            'planting_year' => $validated['planting_year'] ?? null,
            'location_label' => $validated['location_label'] ?? null,
            'is_active' => $validated['is_active'] ?? $estate->is_active,
        ]);

        return back()->with('success', 'Data kebun berhasil diperbarui.');
    }

    public function destroy(
        Request $request,
        Estate $estate,
        WorkspaceProvisioningService $provisioning,
        AuditLogger $auditLogger,
    ): RedirectResponse {
        $workspace = $provisioning->provisionForUser($request->user());
        abort_unless($estate->workspace_id === $workspace->id, 403);

        $auditLogger->log(
            action: 'estate.deleted',
            actor: $request->user(),
            workspace: $workspace,
            resourceType: 'estate',
            resourceId: $estate->id,
            metadata: ['name' => $estate->name],
            request: $request,
        );

        $estate->delete();

        return back()->with('success', 'Kebun berhasil dihapus.');
    }
}
