import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { EstatesController } from './estates/estates.controller';
import { HarvestRecorderService } from './harvests/harvest-recorder.service';
import { HarvestsController } from './harvests/harvests.controller';
import { PriceReferencesController, PublicPricesController } from './prices/prices.controller';
import { PrismaModule } from './prisma/prisma.module';
import { PrivacyController } from './privacy/privacy.controller';
import { ReportsController } from './reports/reports.controller';
import { SyncController } from './sync/sync.controller';
import { TransactionsController } from './transactions/transactions.controller';

@Controller()
class HealthController {
    @Get('health')
    health() {
        return { status: 'ok', service: 'sawitkalkulator-api' };
    }
}

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        ThrottlerModule.forRoot({
            throttlers: [
                {
                    ttl: 60000,
                    limit: 120,
                },
            ],
            skipIf: () => process.env.NODE_ENV === 'test',
        }),
        PrismaModule,
        AuthModule,
    ],
    controllers: [
        HealthController,
        PublicPricesController,
        EstatesController,
        HarvestsController,
        TransactionsController,
        ReportsController,
        PriceReferencesController,
        SyncController,
        PrivacyController,
    ],
    providers: [
        HarvestRecorderService,
        {
            provide: APP_GUARD,
            useClass: ThrottlerGuard,
        },
    ],
})
export class AppModule {}
