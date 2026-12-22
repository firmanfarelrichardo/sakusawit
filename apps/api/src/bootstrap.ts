import { INestApplication } from '@nestjs/common';
import { json } from 'express';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';

export function configureApp(app: INestApplication): void {
    app.use(json({ limit: '512kb' }));
    app.setGlobalPrefix('api/v1', { exclude: ['health'] });

    const isProd = process.env.NODE_ENV === 'production';

    app.use(
        helmet({
            frameguard: { action: 'deny' },
            hsts: isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'none'"],
                    frameAncestors: ["'none'"],
                },
            },
            crossOriginResourcePolicy: { policy: 'same-origin' },
        }),
    );

    app.use((_req: Request, res: Response, next: NextFunction) => {
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        next();
    });

    const vercelOrigins = [
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
        process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : '',
    ].filter(Boolean);

    const allowedOrigins = Array.from(
        new Set([
            ...(
                process.env.CORS_ORIGINS ||
                'http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost,http://localhost'
            )
                .split(',')
                .map((o) => o.trim())
                .filter(Boolean),
            ...vercelOrigins,
        ]),
    );

    app.enableCors({
        origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
            if (!origin || allowedOrigins.includes(origin)) {
                callback(null, true);
                return;
            }
            callback(new Error('Origin tidak diizinkan oleh kebijakan CORS.'));
        },
        credentials: false,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Workspace-Id'],
    });
}
