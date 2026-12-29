import { BadRequestException, Body, Controller, Delete, Get, Put, Req, Res, UseGuards } from '@nestjs/common';
import {
    type ChangePasswordInput,
    changePasswordSchema,
    deleteAccountSchema,
    type UpdateProfileInput,
    updateProfileSchema,
} from '@sawit/shared';
import type { Request, Response } from 'express';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AuditLoggerService } from '../common/audit-logger.service';
import { hashPassword, verifyPassword } from '../common/password.util';
import {
    serializeEstate,
    serializeHarvest,
    serializePriceReference,
    serializeTransaction,
    serializeUser,
    serializeWorkspace,
} from '../common/serializers';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PrivacyController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    @Put('profile')
    async updateProfile(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
    ) {
        const phone = body.phone?.trim() || null;
        if (phone && phone !== auth.user.phone) {
            const exists = await this.prisma.user.findUnique({ where: { phone } });
            if (exists && exists.id !== auth.user.id) {
                throw new BadRequestException({
                    message: 'Nomor telepon sudah dipakai akun lain.',
                    errors: { phone: 'Nomor telepon sudah terdaftar.' },
                });
            }
        }

        const shouldUpdateWorkspace = auth.role === 'owner';
        const nextWorkspaceName = body.workspaceName?.trim();
        const [user, workspace] = await this.prisma.$transaction([
            this.prisma.user.update({
                where: { id: auth.user.id },
                data: { name: body.name, phone },
            }),
            shouldUpdateWorkspace
                ? this.prisma.workspace.update({
                      where: { id: auth.workspace.id },
                      data: {
                          ...(nextWorkspaceName ? { name: nextWorkspaceName } : {}),
                          ...(body.defaultRegion !== undefined
                              ? { defaultRegion: body.defaultRegion?.trim() || null }
                              : {}),
                      },
                  })
                : this.prisma.workspace.findUniqueOrThrow({
                      where: { id: auth.workspace.id },
                  }),
        ]);

        return {
            user: serializeUser(user),
            workspace: serializeWorkspace(workspace, auth.role),
        };
    }

    @Put('password')
    async changePassword(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
        @Req() req: Request,
    ) {
        const valid = await verifyPassword(body.currentPassword, auth.user.passwordHash);
        if (!valid) {
            throw new BadRequestException({
                message: 'Kata sandi lama tidak sesuai.',
                errors: { currentPassword: 'Kata sandi lama tidak sesuai.' },
            });
        }

        const passwordHash = await hashPassword(body.newPassword);
        await this.prisma.$transaction([
            this.prisma.user.update({
                where: { id: auth.user.id },
                data: { passwordHash },
            }),
            this.prisma.refreshToken.updateMany({
                where: { userId: auth.user.id, revokedAt: null },
                data: { revokedAt: new Date() },
            }),
        ]);

        await this.auditLogger.log({
            action: 'auth.password_changed',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'user',
            resourceId: auth.user.id,
            ipAddress: req.ip ?? null,
        });

        return { ok: true };
    }

    @Get('export-data')
    async exportData(
        @CurrentAuth() auth: AuthContextPayload,
        @Req() req: Request,
        @Res() res: Response,
    ): Promise<void> {
        await this.auditLogger.log({
            action: 'privacy.exported',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'user',
            resourceId: auth.user.id,
            ipAddress: req.ip ?? null,
        });

        const [estates, harvests, transactions, personalPrices] = await Promise.all([
            this.prisma.estate.findMany({ where: { workspaceId: auth.workspace.id } }),
            this.prisma.harvestRecord.findMany({
                where: { workspaceId: auth.workspace.id },
                include: { estate: { select: { clientUuid: true } } },
                orderBy: { harvestDate: 'desc' },
            }),
            this.prisma.transaction.findMany({
                where: { workspaceId: auth.workspace.id },
                include: {
                    estate: { select: { clientUuid: true } },
                    harvestRecord: { select: { clientUuid: true } },
                    category: { select: { slug: true } },
                },
                orderBy: { transactionDate: 'desc' },
            }),
            this.prisma.tbsPriceReference.findMany({
                where: { workspaceId: auth.workspace.id },
                orderBy: { effectiveDate: 'desc' },
            }),
        ]);

        const payload = {
            exportedAt: new Date().toISOString(),
            complianceNote: 'Ekspor data subjek sesuai hak akses UU PDP No. 27/2022.',
            user: serializeUser(auth.user),
            workspace: serializeWorkspace(auth.workspace, auth.role),
            estates: estates.map(serializeEstate),
            harvestRecords: harvests.map(serializeHarvest),
            transactions: transactions.map(serializeTransaction),
            personalPriceReferences: personalPrices.map(serializePriceReference),
        };

        res.setHeader(
            'Content-Disposition',
            `attachment; filename="saku-data-${new Date().toISOString().slice(0, 10)}.json"`,
        );
        res.json(payload);
    }

    @Delete('account')
    @Roles('owner')
    async deleteAccount(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(deleteAccountSchema)) body: { password: string },
        @Req() req: Request,
    ) {
        const valid = await verifyPassword(body.password, auth.user.passwordHash);
        if (!valid) {
            throw new BadRequestException({
                message: 'Kata sandi tidak sesuai.',
                errors: { password: 'Kata sandi tidak sesuai.' },
            });
        }

        await this.auditLogger.log({
            action: 'privacy.account_deleted',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'user',
            resourceId: auth.user.id,
            ipAddress: req.ip ?? null,
        });

        await this.prisma.$transaction(async (tx) => {
            await tx.workspace.deleteMany({ where: { ownerUserId: auth.user.id } });
            await tx.user.delete({ where: { id: auth.user.id } });
        });

        return { ok: true };
    }
}
