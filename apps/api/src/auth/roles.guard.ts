import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { WorkspaceRole } from '@sawit/shared';
import type { AuthContextPayload } from './jwt.strategy';

export const ROLES_KEY = 'sawit_roles';

export const Roles = (...roles: WorkspaceRole[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<WorkspaceRole[]>(ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!requiredRoles || requiredRoles.length === 0) {
            return true;
        }

        const req = context.switchToHttp().getRequest<{ user?: AuthContextPayload }>();
        const role = req.user?.role;
        if (!role || !requiredRoles.includes(role)) {
            throw new ForbiddenException('Akses ditolak: peran Anda tidak memiliki izin untuk tindakan ini.');
        }
        return true;
    }
}
