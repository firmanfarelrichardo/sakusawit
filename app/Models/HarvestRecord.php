<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class HarvestRecord extends Model
{
    /** @var list<string> */
    protected $fillable = [
        'workspace_id',
        'estate_id',
        'recorded_by_user_id',
        'idempotency_key',
        'harvest_date',
        'gross_weight_kg',
        'tare_weight_kg',
        'sortation_percent',
        'sortation_weight_kg',
        'net_weight_kg',
        'bunch_count',
        'bjr_kg',
        'price_per_kg_snapshot',
        'gross_revenue_idr',
        'harvest_labor_idr',
        'langsir_idr',
        'transport_idr',
        'other_deduction_idr',
        'harvest_cost_total_idr',
        'net_revenue_idr',
        'buyer_ram_name',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'harvest_date' => 'date:Y-m-d',
            'gross_weight_kg' => 'float',
            'tare_weight_kg' => 'float',
            'sortation_percent' => 'float',
            'sortation_weight_kg' => 'float',
            'net_weight_kg' => 'float',
            'bunch_count' => 'integer',
            'bjr_kg' => 'float',
            'price_per_kg_snapshot' => 'integer',
            'gross_revenue_idr' => 'integer',
            'harvest_labor_idr' => 'integer',
            'langsir_idr' => 'integer',
            'transport_idr' => 'integer',
            'other_deduction_idr' => 'integer',
            'harvest_cost_total_idr' => 'integer',
            'net_revenue_idr' => 'integer',
        ];
    }

    public function scopeForWorkspace(Builder $query, Workspace|int $workspace): Builder
    {
        $id = $workspace instanceof Workspace ? $workspace->id : $workspace;

        return $query->where('workspace_id', $id);
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function estate(): BelongsTo
    {
        return $this->belongsTo(Estate::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by_user_id');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }
}
