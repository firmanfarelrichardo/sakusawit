import { Controller, Get, Header, Query, Res, UseGuards } from '@nestjs/common';
import { calculateHppPerKg, type FinancialReportDto, todayIsoDate } from '@sawit/shared';
import Decimal from 'decimal.js';
import type { Response } from 'express';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';

function safeCsvCell(value: string): string {
    const safe =
        value.length > 0 && ['=', '+', '-', '@', '\t', '\r'].includes(value[0]) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
}

function monthLabelId(yearMonth: string): string {
    const parsed = new Date(`${yearMonth}-01T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return yearMonth;
    return new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' }).format(parsed);
}

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('owner', 'manager')
export class ReportsController {
    constructor(private readonly prisma: PrismaService) {}

    @Get('summary')
    async summary(
        @CurrentAuth() auth: AuthContextPayload,
        @Query('from') fromParam?: string,
        @Query('to') toParam?: string,
        @Query('estateUuid') estateUuidParam?: string,
    ): Promise<{ data: FinancialReportDto }> {
        const today = todayIsoDate();
        const from = fromParam || `${today.slice(0, 4)}-01-01`;
        const to = toParam || today;

        let estateFilterId: number | null = null;
        let resolvedEstateUuid: string | null = null;
        if (estateUuidParam) {
            const est = await this.prisma.estate.findFirst({
                where: { workspaceId: auth.workspace.id, clientUuid: estateUuidParam, deletedAt: null },
            });
            if (est) {
                estateFilterId = est.id;
                resolvedEstateUuid = est.clientUuid;
            }
        }

        const [transactions, harvests, estates] = await Promise.all([
            this.prisma.transaction.findMany({
                where: {
                    workspaceId: auth.workspace.id,
                    deletedAt: null,
                    transactionDate: { gte: from, lte: to },
                    ...(estateFilterId !== null ? { estateId: estateFilterId } : {}),
                },
                include: { category: true, estate: true },
                orderBy: { transactionDate: 'asc' },
            }),
            this.prisma.harvestRecord.findMany({
                where: {
                    workspaceId: auth.workspace.id,
                    deletedAt: null,
                    harvestDate: { gte: from, lte: to },
                    ...(estateFilterId !== null ? { estateId: estateFilterId } : {}),
                },
                orderBy: { harvestDate: 'asc' },
            }),
            this.prisma.estate.findMany({
                where: {
                    workspaceId: auth.workspace.id,
                    deletedAt: null,
                    isActive: true,
                    ...(estateFilterId !== null ? { id: estateFilterId } : {}),
                },
                orderBy: { name: 'asc' },
            }),
        ]);

        let totalIncomeIdr = 0;
        let totalExpenseIdr = 0;
        const monthlyMap = new Map<string, { incomeIdr: number; expenseIdr: number }>();
        const expenseCatMap = new Map<
            string,
            { categorySlug: string; categoryName: string; groupName: string; amountIdr: number }
        >();

        for (const tx of transactions) {
            const amt = Number(tx.amountIdr);
            const ym = tx.transactionDate.slice(0, 7);
            const bucket = monthlyMap.get(ym) ?? { incomeIdr: 0, expenseIdr: 0 };

            if (tx.type === 'income') {
                totalIncomeIdr += amt;
                bucket.incomeIdr += amt;
            } else {
                totalExpenseIdr += amt;
                bucket.expenseIdr += amt;

                const catKey = tx.category.slug;
                const catBucket = expenseCatMap.get(catKey) ?? {
                    categorySlug: tx.category.slug,
                    categoryName: tx.category.name,
                    groupName: tx.category.groupName,
                    amountIdr: 0,
                };
                catBucket.amountIdr += amt;
                expenseCatMap.set(catKey, catBucket);
            }
            monthlyMap.set(ym, bucket);
        }

        const netProfitIdr = totalIncomeIdr - totalExpenseIdr;

        let totalNetWeightDec = new Decimal(0);
        let totalHarvestGrossIdr = 0;
        for (const h of harvests) {
            totalNetWeightDec = totalNetWeightDec.add(new Decimal(h.netWeightKg.toString()));
            totalHarvestGrossIdr += Number(h.grossRevenueIdr);
        }

        const totalNetWeightKg = totalNetWeightDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
        const hppPerKg = calculateHppPerKg(totalExpenseIdr, totalNetWeightKg);
        const averagePricePerKg =
            totalNetWeightKg > 0
                ? new Decimal(totalHarvestGrossIdr)
                      .div(totalNetWeightKg)
                      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
                      .toNumber()
                : null;
        const marginPerKg =
            averagePricePerKg !== null && hppPerKg !== null ? averagePricePerKg - hppPerKg : null;

        const totalAreaHectares = estates
            .reduce((acc, e) => acc.add(new Decimal(e.areaHectares.toString())), new Decimal(0))
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber();

        const yieldTonPerHectare =
            totalAreaHectares > 0 && totalNetWeightKg > 0
                ? new Decimal(totalNetWeightKg)
                      .div(1000)
                      .div(totalAreaHectares)
                      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
                      .toNumber()
                : null;

        const monthlySeries = Array.from(monthlyMap.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([month, v]) => ({
                month,
                label: monthLabelId(month),
                incomeIdr: v.incomeIdr,
                expenseIdr: v.expenseIdr,
                netIdr: v.incomeIdr - v.expenseIdr,
            }));

        const expenseByCategory = Array.from(expenseCatMap.values())
            .sort((a, b) => b.amountIdr - a.amountIdr)
            .map((item) => ({
                ...item,
                sharePercent:
                    totalExpenseIdr > 0
                        ? new Decimal(item.amountIdr)
                              .mul(100)
                              .div(totalExpenseIdr)
                              .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
                              .toNumber()
                        : 0,
            }));

        const estateBreakdown = estates.map((est) => {
            const eIncome = transactions
                .filter((t) => t.estateId === est.id && t.type === 'income')
                .reduce((s, t) => s + Number(t.amountIdr), 0);
            const eExpense = transactions
                .filter((t) => t.estateId === est.id && t.type === 'expense')
                .reduce((s, t) => s + Number(t.amountIdr), 0);
            const eWeight = harvests
                .filter((h) => h.estateId === est.id)
                .reduce((s, h) => s.add(new Decimal(h.netWeightKg.toString())), new Decimal(0))
                .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
                .toNumber();
            const area = Number(est.areaHectares);

            return {
                clientUuid: est.clientUuid,
                name: est.name,
                areaHectares: area,
                netWeightKg: eWeight,
                yieldTonPerHectare:
                    area > 0 && eWeight > 0
                        ? new Decimal(eWeight).div(1000).div(area).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()
                        : null,
                incomeIdr: eIncome,
                expenseIdr: eExpense,
                netProfitIdr: eIncome - eExpense,
                hppPerKg: calculateHppPerKg(eExpense, eWeight),
            };
        });

        return {
            data: {
                from,
                to,
                estateUuid: resolvedEstateUuid,
                totalIncomeIdr,
                totalExpenseIdr,
                netProfitIdr,
                totalNetWeightKg,
                harvestCount: harvests.length,
                hppPerKg,
                averagePricePerKg,
                marginPerKg,
                totalAreaHectares,
                yieldTonPerHectare,
                monthlySeries,
                expenseByCategory,
                estateBreakdown,
            },
        };
    }

    @Get('export.csv')
    @Header('Content-Type', 'text/csv; charset=UTF-8')
    async exportCsv(
        @CurrentAuth() auth: AuthContextPayload,
        @Res() res: Response,
        @Query('from') fromParam?: string,
        @Query('to') toParam?: string,
        @Query('estateUuid') estateUuidParam?: string,
    ): Promise<void> {
        const today = todayIsoDate();
        const from = fromParam || `${today.slice(0, 4)}-01-01`;
        const to = toParam || today;

        let estateFilterId: number | undefined;
        if (estateUuidParam) {
            const est = await this.prisma.estate.findFirst({
                where: { workspaceId: auth.workspace.id, clientUuid: estateUuidParam },
            });
            estateFilterId = est?.id;
        }

        const transactions = await this.prisma.transaction.findMany({
            where: {
                workspaceId: auth.workspace.id,
                deletedAt: null,
                transactionDate: { gte: from, lte: to },
                ...(estateFilterId !== undefined ? { estateId: estateFilterId } : {}),
            },
            include: { category: true, estate: true },
            orderBy: [{ transactionDate: 'asc' }, { id: 'asc' }],
        });

        const lines = [
            ['Tanggal', 'Tipe', 'Kelompok', 'Kategori', 'Kebun', 'Jumlah (Rp)', 'Keterangan']
                .map(safeCsvCell)
                .join(','),
        ];

        for (const tx of transactions) {
            lines.push(
                [
                    safeCsvCell(tx.transactionDate),
                    safeCsvCell(tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
                    safeCsvCell(tx.category.groupName),
                    safeCsvCell(tx.category.name),
                    safeCsvCell(tx.estate?.name ?? 'Umum'),
                    String(Number(tx.amountIdr)),
                    safeCsvCell(tx.description ?? ''),
                ].join(','),
            );
        }

        res.setHeader(
            'Content-Disposition',
            `attachment; filename="laporan-kas-sawit-${from}-sd-${to}.csv"`,
        );
        res.send(`\uFEFF${lines.join('\r\n')}`);
    }
}
