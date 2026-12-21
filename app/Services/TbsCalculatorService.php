<?php

namespace App\Services;

use App\Data\TbsCalculationInput;
use App\Data\TbsCalculationResult;

class TbsCalculatorService
{
    public function calculate(TbsCalculationInput $input): TbsCalculationResult
    {
        $gross = $this->formatDecimal(max(0.0, $input->grossWeightKg), 2);
        $tare = $this->formatDecimal(max(0.0, $input->tareWeightKg), 2);
        $sortationPct = $this->formatDecimal(min(100.0, max(0.0, $input->sortationPercent)), 2);
        $pricePerKg = max(0, $input->pricePerKg);

        $weightAfterTare = bcsub($gross, $tare, 4);
        if (bccomp($weightAfterTare, '0', 4) <= 0) {
            $weightAfterTare = '0.0000';
        }

        $sortationFraction = bcdiv($sortationPct, '100', 6);
        $sortationWeightRaw = bcmul($weightAfterTare, $sortationFraction, 6);
        $sortationWeight = $this->roundDecimalHalfUp($sortationWeightRaw, 2);

        $netWeight = bcsub($weightAfterTare, $sortationWeight, 2);
        if (bccomp($netWeight, '0', 2) <= 0) {
            $netWeight = '0.00';
        }

        $grossRevenueIdr = $this->roundToIntHalfUp(bcmul($netWeight, (string) $pricePerKg, 4));

        $bunchCount = ($input->bunchCount !== null && $input->bunchCount > 0) ? $input->bunchCount : null;
        $bjrKg = $bunchCount !== null && bccomp($gross, '0', 2) > 0
            ? (float) $this->roundDecimalHalfUp(bcdiv($gross, (string) $bunchCount, 6), 2)
            : null;

        $harvestLaborIdr = $this->resolveCost($input->laborMode, max(0, $input->laborRate), $netWeight, $bunchCount);
        $langsirIdr = $this->resolveCost($input->langsirMode, max(0, $input->langsirRate), $netWeight, $bunchCount);
        $transportIdr = $this->resolveCost($input->transportMode, max(0, $input->transportRate), $netWeight, $bunchCount);
        $otherDeductionIdr = max(0, $input->otherDeductionIdr);

        $harvestCostTotalIdr = $harvestLaborIdr + $langsirIdr + $transportIdr + $otherDeductionIdr;
        $netRevenueIdr = $grossRevenueIdr - $harvestCostTotalIdr;

        $effectivePricePerKg = bccomp($netWeight, '0', 2) > 0
            ? $this->roundToIntHalfUp(bcdiv((string) $netRevenueIdr, $netWeight, 4))
            : 0;

        return new TbsCalculationResult(
            grossWeightKg: (float) $gross,
            tareWeightKg: (float) $tare,
            sortationPercent: (float) $sortationPct,
            sortationWeightKg: (float) $sortationWeight,
            netWeightKg: (float) $netWeight,
            bunchCount: $bunchCount,
            bjrKg: $bjrKg,
            pricePerKgSnapshot: $pricePerKg,
            grossRevenueIdr: $grossRevenueIdr,
            harvestLaborIdr: $harvestLaborIdr,
            langsirIdr: $langsirIdr,
            transportIdr: $transportIdr,
            otherDeductionIdr: $otherDeductionIdr,
            harvestCostTotalIdr: $harvestCostTotalIdr,
            netRevenueIdr: $netRevenueIdr,
            effectivePricePerKg: $effectivePricePerKg,
        );
    }

    public function calculateHppPerKg(int $totalExpenseIdr, float $totalNetWeightKg): ?int
    {
        $weight = $this->formatDecimal($totalNetWeightKg, 2);
        if (bccomp($weight, '0', 2) <= 0) {
            return null;
        }

        return $this->roundToIntHalfUp(bcdiv((string) max(0, $totalExpenseIdr), $weight, 4));
    }

    private function resolveCost(string $mode, int $rate, string $netWeightKg, ?int $bunchCount): int
    {
        if ($rate <= 0) {
            return 0;
        }

        return match ($mode) {
            'per_kg' => $this->roundToIntHalfUp(bcmul($netWeightKg, (string) $rate, 4)),
            'per_bunch' => $bunchCount !== null ? $rate * $bunchCount : 0,
            'flat' => $rate,
            default => 0,
        };
    }

    private function formatDecimal(float $value, int $scale): string
    {
        return number_format($value, $scale, '.', '');
    }

    private function roundDecimalHalfUp(string $number, int $precision): string
    {
        $negative = str_starts_with($number, '-');
        $abs = ltrim($number, '-');
        $increment = '0.'.str_repeat('0', $precision).'5';
        $rounded = bcadd($abs, $increment, $precision);

        return ($negative && bccomp($rounded, '0', $precision) !== 0) ? '-'.$rounded : $rounded;
    }

    private function roundToIntHalfUp(string $number): int
    {
        return (int) $this->roundDecimalHalfUp($number, 0);
    }
}
