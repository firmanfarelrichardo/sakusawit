<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Estate extends Model
{
    /** @var list<string> */
    protected $fillable = [
        'workspace_id',
        'name',
        'area_hectares',
        'tree_count',
        'planting_year',
        'location_label',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'area_hectares' => 'float',
            'tree_count' => 'integer',
            'planting_year' => 'integer',
            'is_active' => 'boolean',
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

    public function harvestRecords(): HasMany
    {
        return $this->hasMany(HarvestRecord::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }
}
