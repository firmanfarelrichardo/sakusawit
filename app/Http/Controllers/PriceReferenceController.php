<?php

namespace App\Http\Controllers;

use App\Models\TbsPriceReference;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class PriceReferenceController extends Controller
{
    public function store(Request $request, WorkspaceProvisioningService $provisioning): RedirectResponse
    {
        $workspace = $provisioning->provisionForUser($request->user());

        $validated = $request->validate([
            'province' => ['required', 'string', 'max:80'],
            'regency' => ['nullable', 'string', 'max:100'],
            'buyer_name' => ['required', 'string', 'max:120'],
            'tree_age_years' => ['nullable', 'integer', 'min:1', 'max:40'],
            'price_per_kg' => ['required', 'integer', 'min:1', 'max:1000000'],
            'effective_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        TbsPriceReference::create([
            'workspace_id' => $workspace->id,
            'province' => $validated['province'],
            'regency' => $validated['regency'] ?? null,
            'buyer_name' => $validated['buyer_name'],
            'tree_age_years' => $validated['tree_age_years'] ?? null,
            'price_per_kg' => $validated['price_per_kg'],
            'effective_date' => $validated['effective_date'],
            'notes' => $validated['notes'] ?? null,
        ]);

        return back()->with('success', 'Catatan harga TBS berhasil disimpan.');
    }

    public function destroy(
        Request $request,
        TbsPriceReference $priceReference,
        WorkspaceProvisioningService $provisioning,
    ): RedirectResponse {
        $workspace = $provisioning->provisionForUser($request->user());
        abort_unless($priceReference->workspace_id === $workspace->id, 403);

        $priceReference->delete();

        return back()->with('success', 'Catatan harga dihapus.');
    }
}
