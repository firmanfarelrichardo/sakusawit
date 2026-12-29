import { Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { type HarvestInput, harvestInputSchema } from '@sawit/shared';
import type { Request } from 'express';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AuditLoggerService } from '../common/audit-logger.service';
import { serializeHarvest } from '../common/serializers';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { HarvestRecorderService } from './harvest-recorder.service';

@Controller('harvests')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HarvestsController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly recorder: HarvestRecorderService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    @Get()
    async list(@CurrentAuth() auth: AuthContextPayload) {
        const rows = await this.prisma.harvestRecord.findMany({
            where: { workspaceId: auth.workspace.id, deletedAt: null },
            include: { estate: { select: { clientUuid: true } } },
            orderBy: [{ harvestDate: 'desc' }, { id: 'desc' }],
            take: 100,
        });
        return { data: rows.map(serializeHarvest) };
    }

    @Post()
    async create(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(harvestInputSchema)) body: HarvestInput,
    ) {
        const harvest = await this.recorder.record(auth.workspace, auth.user, body);
        return { data: serializeHarvest(harvest) };
    }

    @Put(':clientUuid')
    async update(
        @CurrentAuth() auth: AuthContextPayload,
        @Param('clientUuid') clientUuid: string,
        @Body(new ZodValidationPipe(harvestInputSchema)) body: HarvestInput,
        @Req() req: Request,
    ) {
        const harvest = await this.recorder.update(auth.workspace, auth.user, clientUuid, body, req.ip ?? null);
        return { data: serializeHarvest(harvest) };
    }

    @Delete(':clientUuid')
    @Roles('owner', 'manager')
    async remove(
        @CurrentAuth() auth: AuthContextPayload,
        @Param('clientUuid') clientUuid: string,
        @Req() req: Request,
    ) {
        const existing = await this.prisma.harvestRecord.findFirst({
            where: { workspaceId: auth.workspace.id, clientUuid, deletedAt: null },
        });
        if (!existing) {
            throw new NotFoundException('Catatan panen tidak ditemukan.');
        }

        const now = new Date();
        await this.prisma.$transaction(async (tx) => {
            await tx.transaction.updateMany({
                where: { workspaceId: auth.workspace.id, harvestRecordId: existing.id, deletedAt: null },
                data: { deletedAt: now },
            });
            await tx.tbsPriceReference.updateMany({
                where: { workspaceId: auth.workspace.id, clientUuid: existing.clientUuid, deletedAt: null },
                data: { deletedAt: now },
            });
            await tx.harvestRecord.update({
                where: { id: existing.id },
                data: { deletedAt: now },
            });
        });

        await this.auditLogger.log({
            action: 'harvest.deleted',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'harvest_record',
            resourceId: existing.id,
            metadata: { clientUuid, netRevenueIdr: Number(existing.netRevenueIdr) },
            ipAddress: req.ip ?? null,
        });

        return { ok: true };
    }
}
