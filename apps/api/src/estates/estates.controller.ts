import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { type EstateInput, estateInputSchema, generateUuid, getPlanQuota } from '@sawit/shared';
import type { Request } from 'express';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AuditLoggerService } from '../common/audit-logger.service';
import { serializeEstate } from '../common/serializers';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('estates')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EstatesController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    @Get()
    async list(@CurrentAuth() auth: AuthContextPayload) {
        const estates = await this.prisma.estate.findMany({
            where: { workspaceId: auth.workspace.id, deletedAt: null },
            orderBy: { name: 'asc' },
        });
        return { data: estates.map(serializeEstate) };
    }

    @Post()
    @Roles('owner', 'manager')
    async create(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(estateInputSchema)) body: EstateInput,
    ) {
        const clientUuid = body.clientUuid || generateUuid();
        const existingByUuid = await this.prisma.estate.findUnique({
            where: {
                workspaceId_clientUuid: {
                    workspaceId: auth.workspace.id,
                    clientUuid,
                },
            },
        });
        if (!existingByUuid || existingByUuid.deletedAt) {
            const quota = getPlanQuota(auth.workspace.planTier);
            const activeCount = await this.prisma.estate.count({
                where: { workspaceId: auth.workspace.id, deletedAt: null },
            });
            if (activeCount >= quota.maxEstates) {
                throw new ForbiddenException(
                    `Kuota kebun paket ${quota.label} maksimal ${quota.maxEstates} kebun. Upgrade paket untuk menambah kebun.`,
                );
            }
        }
        const estate = await this.prisma.estate.upsert({
            where: {
                workspaceId_clientUuid: {
                    workspaceId: auth.workspace.id,
                    clientUuid,
                },
            },
            update: {
                name: body.name,
                areaHectares: body.areaHectares,
                treeCount: body.treeCount ?? null,
                plantingYear: body.plantingYear ?? null,
                locationLabel: body.locationLabel?.trim() || null,
                isActive: body.isActive ?? true,
                deletedAt: null,
            },
            create: {
                workspaceId: auth.workspace.id,
                clientUuid,
                name: body.name,
                areaHectares: body.areaHectares,
                treeCount: body.treeCount ?? null,
                plantingYear: body.plantingYear ?? null,
                locationLabel: body.locationLabel?.trim() || null,
                isActive: body.isActive ?? true,
            },
        });
        return { data: serializeEstate(estate) };
    }

    @Put(':clientUuid')
    @Roles('owner', 'manager')
    async update(
        @CurrentAuth() auth: AuthContextPayload,
        @Param('clientUuid') clientUuid: string,
        @Body(new ZodValidationPipe(estateInputSchema)) body: EstateInput,
    ) {
        const existing = await this.prisma.estate.findFirst({
            where: { workspaceId: auth.workspace.id, clientUuid, deletedAt: null },
        });
        if (!existing) {
            throw new NotFoundException('Kebun tidak ditemukan.');
        }

        const updated = await this.prisma.estate.update({
            where: { id: existing.id },
            data: {
                name: body.name,
                areaHectares: body.areaHectares,
                treeCount: body.treeCount ?? null,
                plantingYear: body.plantingYear ?? null,
                locationLabel: body.locationLabel?.trim() || null,
                isActive: body.isActive ?? existing.isActive,
            },
        });
        return { data: serializeEstate(updated) };
    }

    @Delete(':clientUuid')
    @Roles('owner')
    async remove(
        @CurrentAuth() auth: AuthContextPayload,
        @Param('clientUuid') clientUuid: string,
        @Req() req: Request,
    ) {
        const existing = await this.prisma.estate.findFirst({
            where: { workspaceId: auth.workspace.id, clientUuid, deletedAt: null },
        });
        if (!existing) {
            throw new NotFoundException('Kebun tidak ditemukan.');
        }
        if (!existing.id) {
            throw new BadRequestException('Invalid estate');
        }

        await this.prisma.estate.update({
            where: { id: existing.id },
            data: { deletedAt: new Date(), isActive: false },
        });

        await this.auditLogger.log({
            action: 'estate.deleted',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'estate',
            resourceId: existing.id,
            metadata: { name: existing.name, clientUuid },
            ipAddress: req.ip ?? null,
        });

        return { ok: true };
    }
}
