<?php

namespace App\Http\Controllers;

use App\Models\Estate;
use App\Models\TbsPriceReference;
use App\Models\Transaction;
use App\Services\FinancialReportService;
use App\Services\WorkspaceProvisioningService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function index(
        Request $request,
        WorkspaceProvisioningService $provisioning,
        FinancialReportService $reportService,
    ): Response {
        $workspace = $provisioning->provisionForUser($request->user());

        $from = $request->string('from')->toString() ?: now()->startOfYear()->toDateString();
        $to = $request->string('to')->toString() ?: now()->endOfMonth()->toDateString();
        $estateId = $request->integer('estate_id') ?: null;

        if ($estateId !== null) {
            $ownsEstate = Estate::forWorkspace($workspace)->where('id', $estateId)->exists();
            if (! $ownsEstate) {
                $estateId = null;
            }
        }

        $report = $reportService->summarize($workspace, $from, $to, $estateId);

        $priceReferences = TbsPriceReference::where(function ($q) use ($workspace): void {
            $q->where('workspace_id', $workspace->id)->orWhereNull('workspace_id');
        })
            ->orderByDesc('effective_date')
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        return Inertia::render('Reports/Index', [
            'report' => $report,
            'estates' => Estate::forWorkspace($workspace)->orderBy('name')->get(['id', 'name', 'area_hectares']),
            'priceReferences' => $priceReferences,
        ]);
    }

    public function exportCsv(
        Request $request,
        WorkspaceProvisioningService $provisioning,
    ): StreamedResponse {
        $workspace = $provisioning->provisionForUser($request->user());

        $from = $request->string('from')->toString() ?: now()->startOfYear()->toDateString();
        $to = $request->string('to')->toString() ?: now()->endOfMonth()->toDateString();
        $estateId = $request->integer('estate_id') ?: null;

        $transactions = Transaction::forWorkspace($workspace)
            ->with(['category:id,name,group_name', 'estate:id,name'])
            ->whereBetween('transaction_date', [$from, $to])
            ->when($estateId !== null, fn ($q) => $q->where('estate_id', $estateId))
            ->orderBy('transaction_date')
            ->orderBy('id')
            ->get();

        $filename = 'laporan-kas-sawit-'.$from.'-sd-'.$to.'.csv';

        return response()->streamDownload(function () use ($transactions): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }

            // UTF-8 BOM for Indonesian Excel compatibility
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Tanggal', 'Tipe', 'Kelompok', 'Kategori', 'Kebun', 'Jumlah (Rp)', 'Keterangan']);

            foreach ($transactions as $tx) {
                fputcsv($out, [
                    $tx->transaction_date->format('Y-m-d'),
                    $tx->type === 'income' ? 'Pemasukan' : 'Pengeluaran',
                    $this->safeCsvCell($tx->category?->group_name ?? '-'),
                    $this->safeCsvCell($tx->category?->name ?? '-'),
                    $this->safeCsvCell($tx->estate?->name ?? 'Umum'),
                    $tx->amount_idr,
                    $this->safeCsvCell($tx->description ?? ''),
                ]);
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    private function safeCsvCell(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
