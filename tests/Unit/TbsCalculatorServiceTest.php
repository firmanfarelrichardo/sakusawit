<?php

namespace Tests\Unit;

use App\Data\TbsCalculationInput;
use App\Services\TbsCalculatorService;
use PHPUnit\Framework\TestCase;

class TbsCalculatorServiceTest extends TestCase
{
    private TbsCalculatorService $calculator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->calculator = new TbsCalculatorService();
    }

    public function test_calculates_standard_harvest_with_sortation_and_per_kg_costs(): void
    {
        $result = $this->calculator->calculate(new TbsCalculationInput(
            grossWeightKg: 1500.00,
            tareWeightKg: 0.00,
            sortationPercent: 3.00,
            pricePerKg: 2850,
            bunchCount: 100,
            laborMode: 'per_kg',
            laborRate: 200,
            langsirMode: 'per_kg',
            langsirRate: 50,
            transportMode: 'per_kg',
            transportRate: 100,
            otherDeductionIdr: 0,
        ));

        $this->assertSame(45.00, $result->sortationWeightKg);
        $this->assertSame(1455.00, $result->netWeightKg);
        $this->assertSame(4146750, $result->grossRevenueIdr);
        $this->assertSame(291000, $result->harvestLaborIdr);
        $this->assertSame(72750, $result->langsirIdr);
        $this->assertSame(145500, $result->transportIdr);
        $this->assertSame(0, $result->otherDeductionIdr);
        $this->assertSame(509250, $result->harvestCostTotalIdr);
        $this->assertSame(3637500, $result->netRevenueIdr);
        $this->assertSame(15.00, $result->bjrKg);
        $this->assertSame(2500, $result->effectivePricePerKg);
    }

    public function test_calculates_decimal_weights_and_tare_with_exact_half_up_rupiah(): void
    {
        // weight_after_tare = 1250.55 - 20.25 = 1230.30
        // sortation = 1230.30 * 2.5% = 30.7575 -> 30.76
        // net = 1230.30 - 30.76 = 1199.54
        // gross_revenue = 1199.54 * 2875 = 3448677.50 -> 3448678 (HALF_UP)
        $result = $this->calculator->calculate(new TbsCalculationInput(
            grossWeightKg: 1250.55,
            tareWeightKg: 20.25,
            sortationPercent: 2.50,
            pricePerKg: 2875,
        ));

        $this->assertSame(30.76, $result->sortationWeightKg);
        $this->assertSame(1199.54, $result->netWeightKg);
        $this->assertSame(3448678, $result->grossRevenueIdr);
        $this->assertSame(3448678, $result->netRevenueIdr);
        $this->assertNull($result->bjrKg);
    }

    public function test_supports_per_bunch_and_flat_cost_modes(): void
    {
        $result = $this->calculator->calculate(new TbsCalculationInput(
            grossWeightKg: 2000.00,
            tareWeightKg: 0.00,
            sortationPercent: 0.00,
            pricePerKg: 3000,
            bunchCount: 120,
            laborMode: 'per_bunch',
            laborRate: 3500,
            langsirMode: 'flat',
            langsirRate: 150000,
            transportMode: 'flat',
            transportRate: 250000,
            otherDeductionIdr: 50000,
        ));

        $this->assertSame(6000000, $result->grossRevenueIdr);
        $this->assertSame(420000, $result->harvestLaborIdr);
        $this->assertSame(150000, $result->langsirIdr);
        $this->assertSame(250000, $result->transportIdr);
        $this->assertSame(50000, $result->otherDeductionIdr);
        $this->assertSame(870000, $result->harvestCostTotalIdr);
        $this->assertSame(5130000, $result->netRevenueIdr);
        $this->assertSame(16.67, $result->bjrKg);
    }

    public function test_clamps_net_weight_to_zero_when_tare_exceeds_gross(): void
    {
        $result = $this->calculator->calculate(new TbsCalculationInput(
            grossWeightKg: 100.00,
            tareWeightKg: 250.00,
            sortationPercent: 5.00,
            pricePerKg: 2900,
            bunchCount: 0,
        ));

        $this->assertSame(0.00, $result->sortationWeightKg);
        $this->assertSame(0.00, $result->netWeightKg);
        $this->assertSame(0, $result->grossRevenueIdr);
        $this->assertSame(0, $result->netRevenueIdr);
        $this->assertNull($result->bjrKg);
        $this->assertSame(0, $result->effectivePricePerKg);
    }

    public function test_allows_negative_net_revenue_when_deductions_exceed_gross(): void
    {
        $result = $this->calculator->calculate(new TbsCalculationInput(
            grossWeightKg: 200.00,
            tareWeightKg: 0.00,
            sortationPercent: 0.00,
            pricePerKg: 2000,
            otherDeductionIdr: 600000,
        ));

        $this->assertSame(400000, $result->grossRevenueIdr);
        $this->assertSame(-200000, $result->netRevenueIdr);
        $this->assertSame(-1000, $result->effectivePricePerKg);
    }

    public function test_calculates_hpp_per_kg_and_returns_null_when_no_harvest_weight(): void
    {
        $this->assertSame(1450, $this->calculator->calculateHppPerKg(2900000, 2000.00));
        $this->assertSame(1334, $this->calculator->calculateHppPerKg(2000000, 1499.50));
        $this->assertNull($this->calculator->calculateHppPerKg(1500000, 0.00));
    }
}
