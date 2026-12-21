import { createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard, PassportStrategy } from '@nestjs/passport';
import { User, Workspace } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceProvisioningService } from '../common/workspace-provisioning.service';

export interface AuthContextPayload {
    user: User;
    workspace: Workspace;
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
        });
    }

    async validate(payload: JwtPayload): Promise<AuthContextPayload> {
        if (!payload?.sub) {
            throw new UnauthorizedException('Token autentikasi tidak valid.');
        }

        const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
        if (!user) {
            throw new UnauthorizedException('Pengguna tidak ditemukan.');
        }

        const workspace = await this.provisioning.provisionForUser(user);
        return { user, workspace };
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
