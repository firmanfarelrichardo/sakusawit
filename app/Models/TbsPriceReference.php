<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TbsPriceReference extends Model
{
    /** @var list<string> */
    protected $fillable = [
        'workspace_id',
        'province',
        'regency',
        'buyer_name',
        'tree_age_years',
        'price_per_kg',
        'effective_date',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'tree_age_years' => 'integer',
            'price_per_kg' => 'integer',
            'effective_date' => 'date:Y-m-d',
        ];
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }
}
