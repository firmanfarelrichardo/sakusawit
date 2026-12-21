<?php

namespace App\Data;

readonly class TbsCalculationInput
{
    public function __construct(
        public float $grossWeightKg,
        public float $tareWeightKg = 0.0,
        public float $sortationPercent = 0.0,
        public int $pricePerKg = 0,
        public ?int $bunchCount = null,
        public string $laborMode = 'per_kg',
        public int $laborRate = 0,
        public string $langsirMode = 'per_kg',
        public int $langsirRate = 0,
        public string $transportMode = 'per_kg',
        public int $transportRate = 0,
        public int $otherDeductionIdr = 0,
    ) {}
}
