<?php

namespace App\Http\Controllers;

use App\Models\Estate;
use App\Models\HarvestRecord;
use App\Models\TbsPriceReference;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CalculatorController extends Controller
{
    public function index(Request $request, WorkspaceProvisioningService $provisioning): Response
    {
        $user = $request->user();
        $workspace = $user ? $provisioning->provisionForUser($user) : null;

        $publicPriceReferences = TbsPriceReference::whereNull('workspace_id')
            ->orderByDesc('effective_date')
            ->orderBy('province')
            ->limit(10)
            ->get();

        $personalPriceReferences = $workspace
            ? TbsPriceReference::where('workspace_id', $workspace->id)
                ->orderByDesc('effective_date')
                ->orderByDesc('id')
                ->limit(8)
                ->get()
            : collect();

        $estates = $workspace
            ? Estate::forWorkspace($workspace)
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'area_hectares', 'location_label'])
            : collect();

        $recentHarvests = $workspace
            ? HarvestRecord::forWorkspace($workspace)
                ->with('estate:id,name')
                ->orderByDesc('harvest_date')
                ->orderByDesc('id')
                ->limit(5)
                ->get()
            : collect();

        return Inertia::render('Calculator/Index', [
            'publicPriceReferences' => $publicPriceReferences,
            'personalPriceReferences' => $personalPriceReferences,
            'estates' => $estates,
            'recentHarvests' => $recentHarvests,
            'lastUsedPrice' => $recentHarvests->first()?->price_per_kg_snapshot
                ?? $personalPriceReferences->first()?->price_per_kg
                ?? $publicPriceReferences->first()?->price_per_kg
                ?? 3000,
        ]);
    }
}
