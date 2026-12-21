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
    type RegisterInput,
    registerSchema,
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

        return {
            accessToken,
            user: serializeUser(user),
            workspace: serializeWorkspace(workspace),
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

        return {
            accessToken,
            user: serializeUser(user),
            workspace: serializeWorkspace(workspace),
        };
    }

    @Get('me')
    @UseGuards(JwtAuthGuard)
    me(@CurrentAuth() auth: AuthContextPayload) {
        return {
            user: serializeUser(auth.user),
            workspace: serializeWorkspace(auth.workspace),
        };
    }

    @Post('logout')
    @HttpCode(200)
    @UseGuards(JwtAuthGuard)
    async logout(@CurrentAuth() auth: AuthContextPayload, @Req() req: Request) {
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
}
