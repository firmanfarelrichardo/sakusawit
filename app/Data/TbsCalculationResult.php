<?php

namespace App\Data;

readonly class TbsCalculationResult
{
    public function __construct(
        public float $grossWeightKg,
        public float $tareWeightKg,
        public float $sortationPercent,
        public float $sortationWeightKg,
        public float $netWeightKg,
        public ?int $bunchCount,
        public ?float $bjrKg,
        public int $pricePerKgSnapshot,
        public int $grossRevenueIdr,
        public int $harvestLaborIdr,
        public int $langsirIdr,
        public int $transportIdr,
        public int $otherDeductionIdr,
        public int $harvestCostTotalIdr,
        public int $netRevenueIdr,
        public int $effectivePricePerKg,
    ) {}
}
