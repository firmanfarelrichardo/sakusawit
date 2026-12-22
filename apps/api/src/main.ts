import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { requireJwtSecret } from './auth/jwt.strategy';
import { configureApp } from './bootstrap';

async function bootstrap() {
    // Fail-closed startup validation
    requireJwtSecret();

    const app = await NestFactory.create(AppModule);
    configureApp(app);

    const port = Number(process.env.PORT || 3001);
    const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
    await app.listen(port, host);
    console.log(`SAKU NestJS API listening on http://${host}:${port}/api/v1`);
}

bootstrap().catch((err) => {
    console.error(err);
    process.exit(1);
});
