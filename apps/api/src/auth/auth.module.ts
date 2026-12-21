import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuditLoggerService } from '../common/audit-logger.service';
import { WorkspaceProvisioningService } from '../common/workspace-provisioning.service';
import { AuthController } from './auth.controller';
import { JwtStrategy, requireJwtSecret } from './jwt.strategy';

@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.registerAsync({
            useFactory: () => ({
                secret: requireJwtSecret(),
                signOptions: {
                    algorithm: 'HS256',
                    expiresIn: (process.env.JWT_EXPIRES_IN || '30d') as never,
                },
            }),
        }),
    ],
    controllers: [AuthController],
    providers: [JwtStrategy, WorkspaceProvisioningService, AuditLoggerService],
    exports: [JwtModule, PassportModule, WorkspaceProvisioningService, AuditLoggerService],
})
export class AuthModule {}
