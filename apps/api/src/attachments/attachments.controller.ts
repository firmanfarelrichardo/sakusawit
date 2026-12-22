import { createHash, randomUUID } from 'node:crypto';
import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    NotFoundException,
    Param,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import {
    generateUuid,
    type ReceiptAttachmentDto,
    type ReceiptAttachmentUploadInput,
    receiptAttachmentUploadSchema,
} from '@sawit/shared';
import type { Request } from 'express';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AuditLoggerService } from '../common/audit-logger.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

const MAX_ATTACHMENT_BYTES = 300 * 1024; // 300 KB

function detectMagicMime(buf: Buffer): 'image/jpeg' | 'image/webp' | null {
    if (buf.length < 12) return null;
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
        return 'image/jpeg';
    }
    // WebP: RIFF....WEBP
    if (
        buf[0] === 0x52 &&
        buf[1] === 0x49 &&
        buf[2] === 0x46 &&
        buf[3] === 0x46 &&
        buf[8] === 0x57 &&
        buf[9] === 0x45 &&
        buf[10] === 0x42 &&
        buf[11] === 0x50
    ) {
        return 'image/webp';
    }
    return null;
}

@Controller('attachments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttachmentsController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    @Get()
    async list(@CurrentAuth() auth: AuthContextPayload): Promise<{ data: ReceiptAttachmentDto[] }> {
        const rows = await this.prisma.receiptAttachment.findMany({
            where: { workspaceId: auth.workspace.id },
            include: { harvestRecord: { select: { clientUuid: true } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return {
            data: rows.map((r) => ({
                clientUuid: r.clientUuid,
                harvestUuid: r.harvestRecord?.clientUuid ?? null,
                storageKey: r.storageKey,
                mimeType: r.mimeType as 'image/jpeg' | 'image/webp',
                sizeBytes: r.sizeBytes,
                createdAt: r.createdAt.toISOString(),
            })),
        };
    }

    @Post()
    async upload(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(receiptAttachmentUploadSchema)) body: ReceiptAttachmentUploadInput,
        @Req() req: Request,
    ): Promise<{ data: ReceiptAttachmentDto }> {
        const cleanedBase64 = body.base64Data.replace(/^data:image\/[a-z]+;base64,/i, '').trim();
        const buffer = Buffer.from(cleanedBase64, 'base64');

        if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
            throw new BadRequestException({
                message: 'Ukuran foto nota melebihi batas maksimum 300 KB.',
                errors: { base64Data: 'Ukuran berkas harus antara 1 byte hingga 300 KB.' },
            });
        }

        const detectedMime = detectMagicMime(buffer);
        if (!detectedMime || detectedMime !== body.mimeType) {
            throw new BadRequestException({
                message: 'Format berkas tidak valid. Hanya gambar JPEG atau WebP asli yang diizinkan.',
                errors: { mimeType: 'Magic-byte berkas tidak sesuai dengan tipe JPEG/WebP.' },
            });
        }

        let harvestRecordId: number | null = null;
        let resolvedHarvestUuid: string | null = null;
        if (body.harvestUuid) {
            const harvest = await this.prisma.harvestRecord.findFirst({
                where: {
                    workspaceId: auth.workspace.id,
                    clientUuid: body.harvestUuid,
                    deletedAt: null,
                },
            });
            if (!harvest) {
                throw new BadRequestException({
                    message: 'Catatan panen tidak ditemukan di workspace Anda.',
                    errors: { harvestUuid: 'Catatan panen tidak valid.' },
                });
            }
            harvestRecordId = harvest.id;
            resolvedHarvestUuid = harvest.clientUuid;
        }

        const ext = detectedMime === 'image/jpeg' ? 'jpg' : 'webp';
        const storageKey = `receipts/${auth.workspace.clientUuid}/${randomUUID()}.${ext}`;
        const sha256 = createHash('sha256').update(buffer).digest('hex');

        const created = await this.prisma.receiptAttachment.create({
            data: {
                workspaceId: auth.workspace.id,
                harvestRecordId,
                clientUuid: generateUuid(),
                storageKey,
                mimeType: detectedMime,
                sizeBytes: buffer.length,
                sha256,
                dataBase64: cleanedBase64,
            },
        });

        await this.auditLogger.log({
            action: 'attachment.uploaded',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'receipt_attachment',
            resourceId: created.id,
            metadata: { storageKey, mimeType: detectedMime, sizeBytes: buffer.length },
            ipAddress: req.ip ?? null,
        });

        return {
            data: {
                clientUuid: created.clientUuid,
                harvestUuid: resolvedHarvestUuid,
                storageKey: created.storageKey,
                mimeType: created.mimeType as 'image/jpeg' | 'image/webp',
                sizeBytes: created.sizeBytes,
                createdAt: created.createdAt.toISOString(),
            },
        };
    }

    @Delete(':clientUuid')
    @Roles('owner', 'manager')
    async remove(@CurrentAuth() auth: AuthContextPayload, @Param('clientUuid') clientUuid: string) {
        const existing = await this.prisma.receiptAttachment.findFirst({
            where: { workspaceId: auth.workspace.id, clientUuid },
        });
        if (!existing) {
            throw new NotFoundException('Lampiran foto nota tidak ditemukan.');
        }
        await this.prisma.receiptAttachment.delete({ where: { id: existing.id } });
        return { ok: true };
    }
}
