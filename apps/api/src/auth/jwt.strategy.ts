import {
    createParamDecorator,
    ExecutionContext,
    ForbiddenException,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard, PassportStrategy } from '@nestjs/passport';
import { User, Workspace } from '@prisma/client';
import type { WorkspaceRole } from '@sawit/shared';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { WorkspaceProvisioningService } from '../common/workspace-provisioning.service';
import { PrismaService } from '../prisma/prisma.service';

export interface AuthContextPayload {
    user: User;
    workspace: Workspace;
    role: WorkspaceRole;
}

interface JwtPayload {
    sub: number;
    email: string;
}

export function requireJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.trim().length < 32) {
        throw new Error('FATAL: JWT_SECRET environment variable must be set and at least 32 characters long.');
    }
    return secret;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(
        private readonly prisma: PrismaService,
        private readonly provisioning: WorkspaceProvisioningService,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: requireJwtSecret(),
            algorithms: ['HS256'],
            passReqToCallback: true,
        });
    }

    async validate(req: Request, payload: JwtPayload): Promise<AuthContextPayload> {
        if (!payload?.sub) {
            throw new UnauthorizedException('Token autentikasi tidak valid.');
        }

        const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
        if (!user) {
            throw new UnauthorizedException('Pengguna tidak ditemukan.');
        }

        const requestedWorkspaceUuid = req.header('x-workspace-id')?.trim();
        if (requestedWorkspaceUuid) {
            const membership = await this.prisma.workspaceMember.findFirst({
                where: {
                    userId: user.id,
                    workspace: { clientUuid: requestedWorkspaceUuid },
                },
                include: { workspace: true },
            });
            if (!membership) {
                throw new ForbiddenException('Anda bukan anggota workspace yang diminta.');
            }
            return {
                user,
                workspace: membership.workspace,
                role: (membership.workspace.ownerUserId === user.id
                    ? 'owner'
                    : membership.role) as WorkspaceRole,
            };
        }

        const workspace = await this.provisioning.provisionForUser(user);
        const membership = await this.prisma.workspaceMember.findUnique({
            where: {
                workspaceId_userId: {
                    workspaceId: workspace.id,
                    userId: user.id,
                },
            },
        });
        const role = (
            workspace.ownerUserId === user.id ? 'owner' : (membership?.role ?? 'foreman')
        ) as WorkspaceRole;

        return { user, workspace, role };
    }
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

export const CurrentAuth = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext): AuthContextPayload => {
        const req = ctx.switchToHttp().getRequest<{ user?: AuthContextPayload }>();
        if (!req.user) {
            throw new UnauthorizedException('Autentikasi diperlukan.');
        }
        return req.user;
    },
);
