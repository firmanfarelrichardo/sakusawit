<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tbs_price_references', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('workspace_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('province', 80);
            $table->string('regency', 100)->nullable();
            $table->string('buyer_name', 120)->nullable();
            $table->unsignedTinyInteger('tree_age_years')->nullable();
            $table->bigInteger('price_per_kg');
            $table->date('effective_date');
            $table->string('notes', 255)->nullable();
            $table->timestamps();

            $table->index(['workspace_id', 'effective_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tbs_price_references');
    }
};
