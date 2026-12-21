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
    await app.listen(port, '127.0.0.1');
    console.log(`SawitKalkulator NestJS API listening on http://127.0.0.1:${port}/api/v1`);
}

bootstrap().catch((err) => {
    console.error(err);
    process.exit(1);
});
