import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TenantGuard } from '../common/tenant.guard';
import { JwtAuthGuard } from './jwt.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

/**
 * Global guards run for every route, in registration order: authenticate first, then
 * enforce tenancy for any route carrying :orgId. Fail-closed by design, so a new
 * controller cannot skip tenancy by forgetting a decorator.
 */
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
