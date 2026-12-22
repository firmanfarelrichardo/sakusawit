import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Headers,
    HttpCode,
    NotFoundException,
    Post,
    Req,
    ServiceUnavailableException,
    UnauthorizedException,
    UseGuards,
} from '@nestjs/common';
import {
    type BillingCheckoutInput,
    billingCheckoutSchema,
    type BillingWebhookInput,
    billingWebhookSchema,
    getPlanQuota,
    PLAN_QUOTAS,
} from '@sawit/shared';
import type { Request } from 'express';
import { type AuthContextPayload, CurrentAuth, JwtAuthGuard } from '../auth/jwt.strategy';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AuditLoggerService } from '../common/audit-logger.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

const MAX_WEBHOOK_SKEW_SECONDS = 300; // 5 minutes

export function buildBillingWebhookCanonicalString(payload: BillingWebhookInput): string {
    return [
        payload.eventId,
        payload.workspaceUuid,
        payload.provider,
        payload.targetPlan,
        String(payload.amountIdr),
        payload.status,
        String(payload.timestamp),
    ].join('|');
}

export function signBillingWebhook(payload: BillingWebhookInput, secret: string): string {
    const canonical = buildBillingWebhookCanonicalString(payload);
    const digest = createHmac('sha256', secret).update(canonical).digest('hex');
    return `sha256=${digest}`;
}

@Controller('billing')
export class BillingController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditLogger: AuditLoggerService,
    ) {}

    @Get('status')
    @UseGuards(JwtAuthGuard)
    async status(@CurrentAuth() auth: AuthContextPayload) {
        const quota = getPlanQuota(auth.workspace.planTier);
        const [estatesCount, membersCount, events] = await Promise.all([
            this.prisma.estate.count({
                where: { workspaceId: auth.workspace.id, deletedAt: null },
            }),
            this.prisma.workspaceMember.count({
                where: { workspaceId: auth.workspace.id },
            }),
            this.prisma.paymentEvent.findMany({
                where: { workspaceId: auth.workspace.id },
                orderBy: { createdAt: 'desc' },
                take: 10,
            }),
        ]);

        return {
            data: {
                planTier: quota.tier,
                quota,
                plans: Object.values(PLAN_QUOTAS),
                usage: {
                    estatesCount,
                    membersCount,
                },
                recentEvents: events.map((e) => ({
                    externalEventId: e.externalEventId,
                    provider: e.provider,
                    targetPlan: e.targetPlan,
                    amountIdr: Number(e.amountIdr),
                    status: e.status,
                    processedAt: e.processedAt ? e.processedAt.toISOString() : null,
                    createdAt: e.createdAt.toISOString(),
                })),
            },
        };
    }

    @Post('checkout')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('owner')
    async createCheckout(
        @CurrentAuth() auth: AuthContextPayload,
        @Body(new ZodValidationPipe(billingCheckoutSchema)) body: BillingCheckoutInput,
        @Req() req: Request,
    ) {
        const plan = PLAN_QUOTAS[body.targetPlan];
        const externalEventId = `inv_${Date.now()}_${randomUUID().slice(0, 8)}`;

        const event = await this.prisma.paymentEvent.create({
            data: {
                workspaceId: auth.workspace.id,
                externalEventId,
                provider: body.provider,
                targetPlan: plan.tier,
                amountIdr: BigInt(plan.priceMonthlyIdr),
                status: 'pending',
            },
        });

        await this.auditLogger.log({
            action: 'billing.checkout_created',
            actorUserId: auth.user.id,
            workspaceId: auth.workspace.id,
            resourceType: 'payment_event',
            resourceId: event.id,
            metadata: { externalEventId, targetPlan: plan.tier, provider: body.provider, amountIdr: plan.priceMonthlyIdr },
            ipAddress: req.ip ?? null,
        });

        return {
            data: {
                externalEventId: event.externalEventId,
                workspaceUuid: auth.workspace.clientUuid,
                provider: event.provider,
                targetPlan: event.targetPlan,
                amountIdr: Number(event.amountIdr),
                status: event.status,
            },
        };
    }

    @Post('webhook')
    @HttpCode(200)
    async handleWebhook(
        @Headers('x-sawit-signature') signatureHeader: string | undefined,
        @Body(new ZodValidationPipe(billingWebhookSchema)) body: BillingWebhookInput,
        @Req() req: Request,
    ) {
        const secret = process.env.BILLING_WEBHOOK_SECRET;
        if (!secret || secret.trim().length < 32) {
            throw new ServiceUnavailableException('BILLING_WEBHOOK_SECRET belum dikonfigurasi di server.');
        }

        if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
            throw new UnauthorizedException('Signature webhook tidak ditemukan atau format tidak valid.');
        }

        const expectedSig = signBillingWebhook(body, secret);
        const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
        const expectedBuf = Buffer.from(expectedSig, 'utf8');
        if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
            throw new UnauthorizedException('Signature HMAC webhook tidak cocok.');
        }

        const nowSeconds = Math.floor(Date.now() / 1000);
        if (Math.abs(nowSeconds - body.timestamp) > MAX_WEBHOOK_SKEW_SECONDS) {
            throw new UnauthorizedException('Timestamp webhook kedaluwarsa (melebihi batas 5 menit).');
        }

        const workspace = await this.prisma.workspace.findUnique({
            where: { clientUuid: body.workspaceUuid },
        });
        if (!workspace) {
            throw new NotFoundException('Workspace tidak ditemukan.');
        }

        const existingEvent = await this.prisma.paymentEvent.findUnique({
            where: { externalEventId: body.eventId },
        });
        if (existingEvent && existingEvent.processedAt) {
            return { ok: true, idempotentReplay: true, planTier: workspace.planTier };
        }

        const expectedPlan = PLAN_QUOTAS[body.targetPlan];
        if (body.status === 'paid' && body.amountIdr < expectedPlan.priceMonthlyIdr) {
            throw new BadRequestException('Nominal pembayaran kurang dari tarif paket resmi.');
        }

        const now = new Date();
        const nextPlanTier = body.status === 'paid' ? body.targetPlan : workspace.planTier;

        await this.prisma.$transaction(async (tx) => {
            await tx.paymentEvent.upsert({
                where: { externalEventId: body.eventId },
                update: {
                    status: body.status,
                    amountIdr: BigInt(body.amountIdr),
                    processedAt: now,
                },
                create: {
                    workspaceId: workspace.id,
                    externalEventId: body.eventId,
                    provider: body.provider,
                    targetPlan: body.targetPlan,
                    amountIdr: BigInt(body.amountIdr),
                    status: body.status,
                    processedAt: now,
                },
            });

            if (body.status === 'paid') {
                await tx.workspace.update({
                    where: { id: workspace.id },
                    data: { planTier: body.targetPlan },
                });
            }
        });

        await this.auditLogger.log({
            action: body.status === 'paid' ? 'billing.plan_upgraded' : 'billing.payment_failed',
            workspaceId: workspace.id,
            resourceType: 'workspace',
            resourceId: workspace.id,
            metadata: { eventId: body.eventId, targetPlan: body.targetPlan, status: body.status },
            ipAddress: req.ip ?? null,
        });

        return { ok: true, idempotentReplay: false, planTier: nextPlanTier };
    }
}
