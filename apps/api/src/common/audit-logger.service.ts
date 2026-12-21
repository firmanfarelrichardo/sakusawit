import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditLoggerService {
    constructor(private readonly prisma: PrismaService) {}

    async log(params: {
        action: string;
        actorUserId?: number | null;
        workspaceId?: number | null;
        resourceType?: string | null;
        resourceId?: number | null;
        metadata?: Record<string, unknown>;
        ipAddress?: string | null;
    }): Promise<void> {
        await this.prisma.auditLog.create({
            data: {
                action: params.action,
                actorUserId: params.actorUserId ?? null,
                workspaceId: params.workspaceId ?? null,
                resourceType: params.resourceType ?? null,
                resourceId: params.resourceId ?? null,
                metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
                ipAddress: params.ipAddress ?? null,
            },
        });
    }
}
