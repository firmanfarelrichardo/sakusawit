<?php

use App\Http\Controllers\AccountPrivacyController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Auth\RegisteredUserController;
use App\Http\Controllers\CalculatorController;
use App\Http\Controllers\EstateController;
use App\Http\Controllers\HarvestController;
use App\Http\Controllers\PriceReferenceController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\TransactionController;
use Illuminate\Support\Facades\Route;

// Public Guest-First TBS Calculator
Route::get('/', [CalculatorController::class, 'index'])->name('calculator.index');

// Guest Authentication Routes
Route::middleware('guest')->group(function (): void {
    Route::get('/login', [AuthenticatedSessionController::class, 'create'])->name('login');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:15,1');

    Route::get('/register', [RegisteredUserController::class, 'create'])->name('register');
    Route::post('/register', [RegisteredUserController::class, 'store'])->middleware('throttle:10,1');
});

// Authenticated Multi-Tenant SaaS Routes
Route::middleware('auth')->group(function (): void {
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');

    // Harvest Recording (Atomic Ledger Sync + Idempotency)
    Route::post('/harvests', [HarvestController::class, 'store'])->name('harvests.store');
    Route::delete('/harvests/{harvest}', [HarvestController::class, 'destroy'])->name('harvests.destroy');

    // Cashflow Ledger (Income & Expenses)
    Route::get('/transactions', [TransactionController::class, 'index'])->name('transactions.index');
    Route::post('/transactions', [TransactionController::class, 'store'])->name('transactions.store');
    Route::delete('/transactions/{transaction}', [TransactionController::class, 'destroy'])->name('transactions.destroy');

    // Estates / Kebun Management
    Route::get('/estates', [EstateController::class, 'index'])->name('estates.index');
    Route::post('/estates', [EstateController::class, 'store'])->name('estates.store');
    Route::put('/estates/{estate}', [EstateController::class, 'update'])->name('estates.update');
    Route::delete('/estates/{estate}', [EstateController::class, 'destroy'])->name('estates.destroy');

    // Financial Reports, HPP Analytics & CSV Export
    Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
    Route::get('/reports/export.csv', [ReportController::class, 'exportCsv'])->name('reports.export-csv');

    // Personal TBS Price References
    Route::post('/price-references', [PriceReferenceController::class, 'store'])->name('price-references.store');
    Route::delete('/price-references/{priceReference}', [PriceReferenceController::class, 'destroy'])->name('price-references.destroy');

    // Account Profile & UU PDP Privacy Controls
    Route::get('/settings', [AccountPrivacyController::class, 'index'])->name('settings.index');
    Route::put('/settings/profile', [AccountPrivacyController::class, 'updateProfile'])->name('settings.profile');
    Route::get('/settings/export-data', [AccountPrivacyController::class, 'exportData'])->name('settings.export');
    Route::delete('/settings/account', [AccountPrivacyController::class, 'destroyAccount'])->name('settings.account.destroy');
});
