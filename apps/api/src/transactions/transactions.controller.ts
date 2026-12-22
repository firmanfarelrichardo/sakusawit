import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    ForbiddenException,
    Get,
    NotFoundException,
    Param,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { generateUuid, type TransactionInput, transactionInputSchema } from '@sawit/shared';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { serializeCategory, serializeTransaction } from '../common/serializers';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('transactions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TransactionsController {
    constructor(private readonly prisma: PrismaService) {}

    @Get()
    async list(
        @CurrentAuth() auth: AuthContextPayload,
        @Query('from') from?: string,
        @Query('to') to?: string,
        @Query('type') type?: string,
        @Query('estateUuid') estateUuid?: string,
    ) {
        let estateId: number | undefined;
        if (estateUuid) {
            const est = await this.prisma.estate.findFirst({
                where: { workspaceId: auth.workspace.id, clientUuid: estateUuid },
            });
            estateId = est?.id;
        }

        const rows = await this.prisma.transaction.findMany({
            where: {
                workspaceId: auth.workspace.id,
                deletedAt: null,
                ...(type === 'income' || type === 'expense' ? { type } : {}),
                ...(estateId !== undefined ? { estateId } : {}),
                ...(from || to
                    ? {
                          transactionDate: {
                              ...(from ? { gte: from } : {}),
                              ...(to ? { lte: to } : {}),
                          },
                      }
                    : {}),
            },
            include: {
                estate: { select: { clientUuid: true } },
                harvestRecord: { select: { clientUuid: true } },
                category: { select: { slug: true } },
            },
            orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
            take: 250,
        });

        const categories = await this.prisma.transactionCategory.findMany({
            where: { workspaceId: auth.workspace.id, deletedAt: null },
            orderBy: [{ type: 'asc' }, { groupName: 'asc' }, { name: 'asc' }],
        });

        return {
            data: rows.map(serializeTransaction),
            categories: categories.map(serializeCategory),
        };
    }

    @Post()
    async create(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(transactionInputSchema)) body: TransactionInput,
    ) {
        if (auth.role === 'foreman' && body.type === 'income') {
            throw new ForbiddenException(
                'Mandor hanya diperbolehkan mencatat pengeluaran lapangan atau panen.',
            );
        }
        const category = await this.prisma.transactionCategory.findFirst({
            where: {
                workspaceId: auth.workspace.id,
                slug: body.categorySlug,
                type: body.type,
                deletedAt: null,
            },
        });
        if (!category) {
            throw new BadRequestException({
                message: 'Kategori tidak ditemukan di workspace Anda.',
                errors: { categorySlug: 'Kategori tidak valid.' },
            });
        }

        let estateId: number | null = null;
        if (body.estateUuid) {
            const estate = await this.prisma.estate.findFirst({
                where: {
                    workspaceId: auth.workspace.id,
                    clientUuid: body.estateUuid,
                    deletedAt: null,
                },
            });
            if (!estate) {
                throw new BadRequestException({
                    message: 'Kebun tidak valid.',
                    errors: { estateUuid: 'Kebun tidak ditemukan di workspace Anda.' },
                });
            }
            estateId = estate.id;
        }

        const clientUuid = body.clientUuid || generateUuid();
        const created = await this.prisma.transaction.upsert({
            where: {
                workspaceId_clientUuid: {
                    workspaceId: auth.workspace.id,
                    clientUuid,
                },
            },
            update: {
                estateId,
                categoryId: category.id,
                type: body.type,
                amountIdr: BigInt(body.amountIdr),
                transactionDate: body.transactionDate,
                description: body.description?.trim() || null,
                deletedAt: null,
            },
            create: {
                workspaceId: auth.workspace.id,
                estateId,
                categoryId: category.id,
                recordedByUserId: auth.user.id,
                clientUuid,
                idempotencyKey: body.idempotencyKey || null,
                type: body.type,
                amountIdr: BigInt(body.amountIdr),
                transactionDate: body.transactionDate,
                description: body.description?.trim() || null,
            },
            include: {
                estate: { select: { clientUuid: true } },
                harvestRecord: { select: { clientUuid: true } },
                category: { select: { slug: true } },
            },
        });

        return { data: serializeTransaction(created) };
    }

    @Delete(':clientUuid')
    @Roles('owner', 'manager')
    async remove(@CurrentAuth() auth: AuthContextPayload, @Param('clientUuid') clientUuid: string) {
        const existing = await this.prisma.transaction.findFirst({
            where: { workspaceId: auth.workspace.id, clientUuid, deletedAt: null },
        });
        if (!existing) {
            throw new NotFoundException('Transaksi tidak ditemukan.');
        }

        await this.prisma.transaction.update({
            where: { id: existing.id },
            data: { deletedAt: new Date() },
        });

        return { ok: true };
    }
}
