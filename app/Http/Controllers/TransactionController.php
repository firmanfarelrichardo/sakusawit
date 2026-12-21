<?php

namespace App\Http\Controllers;

use App\Models\Estate;
use App\Models\HarvestRecord;
use App\Models\Transaction;
use App\Models\TransactionCategory;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class TransactionController extends Controller
{
    public function index(Request $request, WorkspaceProvisioningService $provisioning): Response
    {
        $workspace = $provisioning->provisionForUser($request->user());

        $type = $request->string('type')->toString();
        $estateId = $request->integer('estate_id') ?: null;
        $from = $request->string('from')->toString() ?: now()->startOfMonth()->toDateString();
        $to = $request->string('to')->toString() ?: now()->endOfMonth()->toDateString();

        $query = Transaction::forWorkspace($workspace)
            ->with(['category:id,name,group_name,type,slug', 'estate:id,name'])
            ->whereBetween('transaction_date', [$from, $to]);

        if (in_array($type, ['income', 'expense'], true)) {
            $query->where('type', $type);
        }

        if ($estateId !== null) {
            $query->where('estate_id', $estateId);
        }

        $transactions = $query
            ->orderByDesc('transaction_date')
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $totalIncome = (int) $transactions->where('type', 'income')->sum('amount_idr');
        $totalExpense = (int) $transactions->where('type', 'expense')->sum('amount_idr');

        $harvests = HarvestRecord::forWorkspace($workspace)
            ->with('estate:id,name')
            ->whereBetween('harvest_date', [$from, $to])
            ->when($estateId !== null, fn ($q) => $q->where('estate_id', $estateId))
            ->orderByDesc('harvest_date')
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        return Inertia::render('Transactions/Index', [
            'filters' => [
                'type' => in_array($type, ['income', 'expense'], true) ? $type : 'all',
                'estate_id' => $estateId,
                'from' => $from,
                'to' => $to,
            ],
            'summary' => [
                'total_income_idr' => $totalIncome,
                'total_expense_idr' => $totalExpense,
                'net_balance_idr' => $totalIncome - $totalExpense,
            ],
            'transactions' => $transactions,
            'harvests' => $harvests,
            'estates' => Estate::forWorkspace($workspace)->orderBy('name')->get(['id', 'name']),
            'categories' => TransactionCategory::forWorkspace($workspace)
                ->orderBy('type')
                ->orderBy('group_name')
                ->orderBy('name')
                ->get(['id', 'type', 'group_name', 'name', 'slug']),
        ]);
    }

    public function store(Request $request, WorkspaceProvisioningService $provisioning): RedirectResponse
    {
        $user = $request->user();
        $workspace = $provisioning->provisionForUser($user);

        $validated = $request->validate([
            'type' => ['required', Rule::in(['income', 'expense'])],
            'category_id' => [
                'required',
                'integer',
                Rule::exists('transaction_categories', 'id')
                    ->where('workspace_id', $workspace->id)
                    ->where('type', $request->input('type')),
            ],
            'estate_id' => [
                'nullable',
                'integer',
                Rule::exists('estates', 'id')->where('workspace_id', $workspace->id),
            ],
            'amount_idr' => ['required', 'integer', 'min:1', 'max:100000000000'],
            'transaction_date' => ['required', 'date'],
            'description' => ['nullable', 'string', 'max:1000'],
        ]);

        Transaction::create([
            'workspace_id' => $workspace->id,
            'estate_id' => $validated['estate_id'] ?? null,
            'category_id' => $validated['category_id'],
            'recorded_by_user_id' => $user->id,
            'type' => $validated['type'],
            'amount_idr' => $validated['amount_idr'],
            'transaction_date' => $validated['transaction_date'],
            'description' => isset($validated['description']) ? trim($validated['description']) : null,
        ]);

        return back()->with('success', 'Transaksi kas berhasil dicatat.');
    }

    public function destroy(
        Request $request,
        Transaction $transaction,
        WorkspaceProvisioningService $provisioning,
    ): RedirectResponse {
        $workspace = $provisioning->provisionForUser($request->user());
        abort_unless($transaction->workspace_id === $workspace->id, 403);

        $transaction->delete();

        return back()->with('success', 'Transaksi berhasil dihapus.');
    }
}
