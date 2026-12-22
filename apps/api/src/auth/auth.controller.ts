import { createHash, randomBytes } from 'node:crypto';
import {
    BadRequestException,
    Body,
    Controller,
    Get,
    HttpCode,
    Post,
    Req,
    UnauthorizedException,
    UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import {
    type AuthSessionDto,
    type LoginInput,
    loginSchema,
    type RefreshTokenInput,
    refreshTokenSchema,
    type RegisterInput,
    registerSchema,
    type WorkspaceRole,
} from '@sawit/shared';
import type { Request } from 'express';
import { AuditLoggerService } from '../common/audit-logger.service';
import { hashPassword, verifyPassword } from '../common/password.util';
import { serializeUser, serializeWorkspace } from '../common/serializers';
import { WorkspaceProvisioningService } from '../common/workspace-provisioning.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from './jwt.strategy';

@Controller('auth')
export class AuthController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly jwtService: JwtService,
        private readonly provisioning: WorkspaceProvisioningService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    @Post('register')
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    async register(
        @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
        @Req() req: Request,
    ): Promise<AuthSessionDto> {
        const existingEmail = await this.prisma.user.findUnique({ where: { email: body.email } });
        if (existingEmail) {
            throw new BadRequestException({
                message: 'Email sudah terdaftar.',
                errors: { email: 'Email sudah digunakan oleh akun lain.' },
            });
        }

        const phone = body.phone?.trim() || null;
        if (phone) {
            const existingPhone = await this.prisma.user.findUnique({ where: { phone } });
            if (existingPhone) {
                throw new BadRequestException({
                    message: 'Nomor telepon sudah terdaftar.',
                    errors: { phone: 'Nomor telepon sudah digunakan.' },
                });
            }
        }

        const passwordHash = await hashPassword(body.password);
        const user = await this.prisma.user.create({
            data: {
                name: body.name,
                email: body.email,
                phone,
                passwordHash,
            },
        });

        const workspace = await this.provisioning.provisionForUser(user, {
            defaultRegion: body.region ?? null,
        });

        await this.auditLogger.log({
            action: 'auth.registered',
            actorUserId: user.id,
            workspaceId: workspace.id,
            resourceType: 'user',
            resourceId: user.id,
            ipAddress: req.ip ?? null,
        });

        const accessToken = await this.jwtService.signAsync({
            sub: user.id,
            email: user.email,
        });
        const refreshToken = await this.issueRefreshToken(user.id, workspace.id);

        return {
            accessToken,
            refreshToken,
            user: serializeUser(user),
            workspace: serializeWorkspace(workspace, 'owner'),
        };
    }

    @Post('login')
    @HttpCode(200)
    @Throttle({ default: { limit: 15, ttl: 60000 } })
    async login(
        @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
        @Req() req: Request,
    ): Promise<AuthSessionDto> {
        const user = await this.prisma.user.findUnique({ where: { email: body.email } });
        if (!user) {
            throw new UnauthorizedException('Email atau kata sandi tidak sesuai.');
        }

        const valid = await verifyPassword(body.password, user.passwordHash);
        if (!valid) {
            throw new UnauthorizedException('Email atau kata sandi tidak sesuai.');
        }

        const workspace = await this.provisioning.provisionForUser(user);
        const role = await this.resolveRole(workspace.id, workspace.ownerUserId, user.id);

        await this.auditLogger.log({
            action: 'auth.login',
            actorUserId: user.id,
            workspaceId: workspace.id,
            resourceType: 'user',
            resourceId: user.id,
            ipAddress: req.ip ?? null,
        });

        const accessToken = await this.jwtService.signAsync({
            sub: user.id,
            email: user.email,
        });
        const refreshToken = await this.issueRefreshToken(user.id, workspace.id);

        return {
            accessToken,
            refreshToken,
            user: serializeUser(user),
            workspace: serializeWorkspace(workspace, role),
        };
    }

    @Post('refresh')
    @HttpCode(200)
    @Throttle({ default: { limit: 30, ttl: 60000 } })
    async refresh(
        @Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput,
        @Req() req: Request,
    ): Promise<AuthSessionDto> {
        const tokenHash = this.hashRefreshToken(body.refreshToken);
        const existing = await this.prisma.refreshToken.findUnique({
            where: { tokenHash },
            include: { user: true },
        });

        if (!existing) {
            throw new UnauthorizedException('Refresh token tidak valid.');
        }

        if (existing.revokedAt) {
            // Reuse detection: revoke all active sessions for this user
            await this.prisma.refreshToken.updateMany({
                where: { userId: existing.userId, revokedAt: null },
                data: { revokedAt: new Date() },
            });
            await this.auditLogger.log({
                action: 'auth.refresh_token_reuse_detected',
                actorUserId: existing.userId,
                workspaceId: existing.workspaceId,
                resourceType: 'user',
                resourceId: existing.userId,
                ipAddress: req.ip ?? null,
            });
            throw new UnauthorizedException('Sesi telah dicabut karena terdeteksi penggunaan ulang token.');
        }

        if (existing.expiresAt.getTime() <= Date.now()) {
            throw new UnauthorizedException('Sesi telah kedaluwarsa. Silakan masuk kembali.');
        }

        const workspace = await this.provisioning.provisionForUser(existing.user);
        const nextRawToken = randomBytes(32).toString('hex');
        const nextTokenHash = this.hashRefreshToken(nextRawToken);
        const nextExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

        await this.prisma.$transaction([
            this.prisma.refreshToken.update({
                where: { id: existing.id },
                data: {
                    revokedAt: new Date(),
                    replacedByTokenHash: nextTokenHash,
                },
            }),
            this.prisma.refreshToken.create({
                data: {
                    userId: existing.userId,
                    workspaceId: workspace.id,
                    tokenHash: nextTokenHash,
                    expiresAt: nextExpiresAt,
                },
            }),
        ]);

        await this.auditLogger.log({
            action: 'auth.token_refreshed',
            actorUserId: existing.userId,
            workspaceId: workspace.id,
            resourceType: 'user',
            resourceId: existing.userId,
            ipAddress: req.ip ?? null,
        });

        const accessToken = await this.jwtService.signAsync({
            sub: existing.user.id,
            email: existing.user.email,
        });

        const role = await this.resolveRole(workspace.id, workspace.ownerUserId, existing.user.id);
        return {
            accessToken,
            refreshToken: nextRawToken,
            user: serializeUser(existing.user),
            workspace: serializeWorkspace(workspace, role),
        };
    }

    @Get('me')
    @UseGuards(JwtAuthGuard)
    me(@CurrentAuth() auth: AuthContextPayload) {
        return {
            user: serializeUser(auth.user),
            workspace: serializeWorkspace(auth.workspace, auth.role),
        };
    }

    @Post('logout')
    @HttpCode(200)
    @UseGuards(JwtAuthGuard)
    async logout(@CurrentAuth() auth: AuthContextPayload, @Req() req: Request) {
        await this.prisma.refreshToken.updateMany({
            where: { userId: auth.user.id, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        await this.auditLogger.log({
            action: 'auth.logout',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'user',
            resourceId: auth.user.id,
            ipAddress: req.ip ?? null,
        });
        return { ok: true };
    }

    private async resolveRole(
        workspaceId: number,
        ownerUserId: number,
        userId: number,
    ): Promise<WorkspaceRole> {
        if (ownerUserId === userId) return 'owner';
        const m = await this.prisma.workspaceMember.findUnique({
            where: { workspaceId_userId: { workspaceId, userId } },
        });
        return (m?.role ?? 'foreman') as WorkspaceRole;
    }

    private hashRefreshToken(rawToken: string): string {
        return createHash('sha256').update(rawToken).digest('hex');
    }

    private async issueRefreshToken(userId: number, workspaceId: number): Promise<string> {
        const rawToken = randomBytes(32).toString('hex');
        const tokenHash = this.hashRefreshToken(rawToken);
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        await this.prisma.refreshToken.create({
            data: { userId, workspaceId, tokenHash, expiresAt },
        });
        return rawToken;
    }
}
