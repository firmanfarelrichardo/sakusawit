<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('harvest_records', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignId('estate_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('recorded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('idempotency_key', 64);
            $table->date('harvest_date');

            $table->decimal('gross_weight_kg', 10, 2);
            $table->decimal('tare_weight_kg', 10, 2)->default(0);
            $table->decimal('sortation_percent', 5, 2)->default(0);
            $table->decimal('sortation_weight_kg', 10, 2)->default(0);
            $table->decimal('net_weight_kg', 10, 2);

            $table->unsignedInteger('bunch_count')->nullable();
            $table->decimal('bjr_kg', 8, 2)->nullable();

            $table->bigInteger('price_per_kg_snapshot');
            $table->bigInteger('gross_revenue_idr');
            $table->bigInteger('harvest_labor_idr')->default(0);
            $table->bigInteger('langsir_idr')->default(0);
            $table->bigInteger('transport_idr')->default(0);
            $table->bigInteger('other_deduction_idr')->default(0);
            $table->bigInteger('harvest_cost_total_idr')->default(0);
            $table->bigInteger('net_revenue_idr');

            $table->string('buyer_ram_name', 120)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['workspace_id', 'idempotency_key']);
            $table->index(['workspace_id', 'harvest_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('harvest_records');
    }
};
