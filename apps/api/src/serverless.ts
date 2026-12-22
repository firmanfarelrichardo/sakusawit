import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AppModule } from './app.module';
import { requireJwtSecret } from './auth/jwt.strategy';
import { configureApp } from './bootstrap';

type RequestHandler = (req: Request, res: Response) => void;

let cachedHandler: RequestHandler | null = null;
let initPromise: Promise<RequestHandler> | null = null;

async function createHandler(): Promise<RequestHandler> {
    // Fail-closed startup validation
    requireJwtSecret();

    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    configureApp(app);
    await app.init();

    return app.getHttpAdapter().getInstance() as RequestHandler;
}

export async function handler(req: Request, res: Response): Promise<void> {
    if (!cachedHandler) {
        if (!initPromise) {
            initPromise = createHandler()
                .then((instance) => {
                    cachedHandler = instance;
                    return instance;
                })
                .catch((err) => {
                    initPromise = null;
                    throw err;
                });
        }
        await initPromise;
    }

    cachedHandler!(req, res);
}
