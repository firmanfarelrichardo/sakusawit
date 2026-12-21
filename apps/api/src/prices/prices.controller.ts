import { Body, Controller, Delete, Get, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { generateUuid, type PriceReferenceInput, priceReferenceInputSchema } from '@sawit/shared';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { serializePriceReference } from '../common/serializers';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('public')
export class PublicPricesController {
    constructor(private readonly prisma: PrismaService) {}

    @Get('price-references')
    async publicReferences() {
        const rows = await this.prisma.tbsPriceReference.findMany({
            where: { workspaceId: null, deletedAt: null },
            orderBy: [{ effectiveDate: 'desc' }, { province: 'asc' }],
            take: 15,
        });
        return { data: rows.map(serializePriceReference) };
    }
}

@Controller('price-references')
@UseGuards(JwtAuthGuard)
export class PriceReferencesController {
    constructor(private readonly prisma: PrismaService) {}

    @Get()
    async list(@CurrentAuth() auth: AuthContextPayload) {
        const rows = await this.prisma.tbsPriceReference.findMany({
            where: {
                deletedAt: null,
                OR: [{ workspaceId: auth.workspace.id }, { workspaceId: null }],
            },
            orderBy: [{ effectiveDate: 'desc' }, { id: 'desc' }],
            take: 30,
        });
        return { data: rows.map(serializePriceReference) };
    }

    @Post()
    async create(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(priceReferenceInputSchema)) body: PriceReferenceInput,
    ) {
        const clientUuid = body.clientUuid || generateUuid();
        const created = await this.prisma.tbsPriceReference.create({
            data: {
                workspaceId: auth.workspace.id,
                clientUuid,
                province: body.province,
                regency: body.regency?.trim() || null,
                buyerName: body.buyerName,
                treeAgeYears: body.treeAgeYears ?? null,
                pricePerKg: BigInt(body.pricePerKg),
                effectiveDate: body.effectiveDate,
                notes: body.notes?.trim() || null,
            },
        });
        return { data: serializePriceReference(created) };
    }

    @Delete(':clientUuid')
    async remove(@CurrentAuth() auth: AuthContextPayload, @Param('clientUuid') clientUuid: string) {
        const existing = await this.prisma.tbsPriceReference.findFirst({
            where: { workspaceId: auth.workspace.id, clientUuid, deletedAt: null },
        });
        if (!existing) {
            throw new NotFoundException('Catatan harga tidak ditemukan.');
        }

        await this.prisma.tbsPriceReference.update({
            where: { id: existing.id },
            data: { deletedAt: new Date() },
        });
        return { ok: true };
    }
}
