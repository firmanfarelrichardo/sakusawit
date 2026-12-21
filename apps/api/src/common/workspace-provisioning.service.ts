import { Injectable } from '@nestjs/common';
import { User, Workspace } from '@prisma/client';
import { DEFAULT_PALM_CATEGORIES, generateUuid } from '@sawit/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WorkspaceProvisioningService {
    constructor(private readonly prisma: PrismaService) {}

    async getPrimaryWorkspaceForUser(userId: number): Promise<Workspace | null> {
        const owned = await this.prisma.workspace.findFirst({
            where: { ownerUserId: userId },
            orderBy: { id: 'asc' },
        });
        if (owned) return owned;

        const membership = await this.prisma.workspaceMember.findFirst({
            where: { userId },
            include: { workspace: true },
            orderBy: { workspaceId: 'asc' },
        });
        return membership?.workspace ?? null;
    }

    async provisionForUser(
        user: User,
        options?: { workspaceName?: string | null; defaultRegion?: string | null },
    ): Promise<Workspace> {
        const existing = await this.getPrimaryWorkspaceForUser(user.id);
        if (existing) {
            return existing;
        }

        return this.prisma.$transaction(async (tx) => {
            const workspace = await tx.workspace.create({
                data: {
                    clientUuid: generateUuid(),
                    name: options?.workspaceName?.trim() || `Kebun ${user.name}`,
                    planTier: 'free',
                    defaultRegion: options?.defaultRegion?.trim() || null,
                    ownerUserId: user.id,
                },
            });

            await tx.workspaceMember.create({
                data: {
                    workspaceId: workspace.id,
                    userId: user.id,
                    role: 'owner',
                },
            });

            await tx.estate.create({
                data: {
                    workspaceId: workspace.id,
                    clientUuid: generateUuid(),
                    name: 'Kebun Utama',
                    areaHectares: 2.0,
                    isActive: true,
                },
            });

            await tx.transactionCategory.createMany({
                data: DEFAULT_PALM_CATEGORIES.map((cat) => ({
                    workspaceId: workspace.id,
                    clientUuid: generateUuid(),
                    type: cat.type,
                    groupName: cat.groupName,
                    name: cat.name,
                    slug: cat.slug,
                    isSystemDefault: true,
                })),
            });

            return workspace;
        });
    }
}
