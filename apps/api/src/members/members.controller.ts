import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    ForbiddenException,
    Get,
    NotFoundException,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import {
    getPlanQuota,
    type InviteMemberInput,
    inviteMemberSchema,
    type UpdateMemberRoleInput,
    updateMemberRoleSchema,
    type WorkspaceMemberDto,
    type WorkspaceRole,
} from '@sawit/shared';
import type { Request } from 'express';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AuditLoggerService } from '../common/audit-logger.service';
import { hashPassword } from '../common/password.util';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Controller('members')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MembersController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    @Get()
    @Roles('owner', 'manager')
    async list(@CurrentAuth() auth: AuthContextPayload): Promise<{ data: WorkspaceMemberDto[] }> {
        const members = await this.prisma.workspaceMember.findMany({
            where: { workspaceId: auth.workspace.id },
            include: { user: true },
            orderBy: { id: 'asc' },
        });
        return {
            data: members.map((m) => ({
                id: m.id,
                userId: m.userId,
                name: m.user.name,
                email: m.user.email,
                phone: m.user.phone,
                role: m.role as WorkspaceRole,
                createdAt: m.createdAt.toISOString(),
            })),
        };
    }

    @Post()
    @Roles('owner')
    async invite(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(inviteMemberSchema)) body: InviteMemberInput,
        @Req() req: Request,
    ): Promise<{ data: WorkspaceMemberDto }> {
        let user = await this.prisma.user.findUnique({ where: { email: body.email } });
        if (!user) {
            if (!body.name || !body.password) {
                throw new BadRequestException({
                    message: 'Akun baru memerlukan nama dan kata sandi awal (minimal 8 karakter).',
                    errors: {
                        name: !body.name ? 'Nama wajib diisi untuk anggota baru.' : '',
                        password: !body.password ? 'Kata sandi awal wajib diisi.' : '',
                    },
                });
            }
            const phone = body.phone?.trim() || null;
            if (phone) {
                const existingPhone = await this.prisma.user.findUnique({ where: { phone } });
                if (existingPhone) {
                    throw new BadRequestException({
                        message: 'Nomor telepon sudah digunakan.',
                        errors: { phone: 'Nomor telepon sudah terdaftar.' },
                    });
                }
            }
            const passwordHash = await hashPassword(body.password);
            user = await this.prisma.user.create({
                data: {
                    name: body.name,
                    email: body.email,
                    phone,
                    passwordHash,
                },
            });
        }

        if (user.id === auth.workspace.ownerUserId) {
            throw new BadRequestException('Pemilik workspace tidak dapat diubah perannya melalui undangan.');
        }

        const existingMember = await this.prisma.workspaceMember.findUnique({
            where: {
                workspaceId_userId: {
                    workspaceId: auth.workspace.id,
                    userId: user.id,
                },
            },
        });
        if (!existingMember) {
            const quota = getPlanQuota(auth.workspace.planTier);
            const memberCount = await this.prisma.workspaceMember.count({
                where: { workspaceId: auth.workspace.id },
            });
            if (memberCount >= quota.maxMembers) {
                throw new ForbiddenException(
                    `Kuota anggota paket ${quota.label} maksimal ${quota.maxMembers} orang. Upgrade paket untuk menambah tim.`,
                );
            }
        }

        const membership = await this.prisma.workspaceMember.upsert({
            where: {
                workspaceId_userId: {
                    workspaceId: auth.workspace.id,
                    userId: user.id,
                },
            },
            update: { role: body.role },
            create: {
                workspaceId: auth.workspace.id,
                userId: user.id,
                role: body.role,
            },
            include: { user: true },
        });

        await this.auditLogger.log({
            action: 'workspace.member_invited',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'workspace_member',
            resourceId: membership.id,
            metadata: { invitedEmail: user.email, role: body.role },
            ipAddress: req.ip ?? null,
        });

        return {
            data: {
                id: membership.id,
                userId: membership.userId,
                name: membership.user.name,
                email: membership.user.email,
                phone: membership.user.phone,
                role: membership.role as WorkspaceRole,
                createdAt: membership.createdAt.toISOString(),
            },
        };
    }

    @Patch(':memberId')
    @Roles('owner')
    async updateRole(
        @CurrentAuth() auth: AuthContextPayload,
        @Param('memberId', ParseIntPipe) memberId: number,
        @Body(new ZodValidationPipe(updateMemberRoleSchema)) body: UpdateMemberRoleInput,
        @Req() req: Request,
    ): Promise<{ data: WorkspaceMemberDto }> {
        const existing = await this.prisma.workspaceMember.findFirst({
            where: { id: memberId, workspaceId: auth.workspace.id },
            include: { user: true },
        });
        if (!existing) {
            throw new NotFoundException('Anggota workspace tidak ditemukan.');
        }
        if (existing.role === 'owner' || existing.userId === auth.workspace.ownerUserId) {
            throw new ForbiddenException('Peran pemilik workspace tidak dapat diubah.');
        }

        const updated = await this.prisma.workspaceMember.update({
            where: { id: existing.id },
            data: { role: body.role },
            include: { user: true },
        });

        await this.auditLogger.log({
            action: 'workspace.member_role_updated',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'workspace_member',
            resourceId: updated.id,
            metadata: { userId: updated.userId, role: body.role },
            ipAddress: req.ip ?? null,
        });

        return {
            data: {
                id: updated.id,
                userId: updated.userId,
                name: updated.user.name,
                email: updated.user.email,
                phone: updated.user.phone,
                role: updated.role as WorkspaceRole,
                createdAt: updated.createdAt.toISOString(),
            },
        };
    }

    @Delete(':memberId')
    @Roles('owner')
    async remove(
        @CurrentAuth() auth: AuthContextPayload,
        @Param('memberId', ParseIntPipe) memberId: number,
        @Req() req: Request,
    ) {
        const existing = await this.prisma.workspaceMember.findFirst({
            where: { id: memberId, workspaceId: auth.workspace.id },
        });
        if (!existing) {
            throw new NotFoundException('Anggota workspace tidak ditemukan.');
        }
        if (existing.role === 'owner' || existing.userId === auth.workspace.ownerUserId) {
            throw new ForbiddenException('Pemilik workspace tidak dapat dihapus dari tim.');
        }

        await this.prisma.workspaceMember.delete({ where: { id: existing.id } });

        await this.auditLogger.log({
            action: 'workspace.member_removed',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'workspace_member',
            resourceId: existing.id,
            metadata: { removedUserId: existing.userId },
            ipAddress: req.ip ?? null,
        });

        return { ok: true };
    }
}
