import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AllExceptionsFilter } from './common/exception.filter';
import { BillingModule } from './billing/billing.module';
import { AiModule } from './ai/ai.module';
import { RateLimitModule } from './common/rate-limit';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { AttendanceModule } from './attendance/attendance.module';
import { EmailModule } from './email/email.module';
import { EmployeesModule } from './employees/employees.module';
import { HealthController } from './health.controller';
import { InvitationsModule } from './invitations/invitations.module';
import { OrganisationsModule } from './organisations/organisations.module';
import { PlatformModule } from './platform/platform.module';
import { PrismaModule } from './prisma/prisma.module';
import { SchedulingModule } from './scheduling/scheduling.module';
import { SitesModule } from './sites/sites.module';

@Module({
  imports: [
    PrismaModule,
    CommonModule,
    EmailModule,
    AuthModule,
    OrganisationsModule,
    InvitationsModule,
    EmployeesModule,
    SitesModule,
    SchedulingModule,
    AttendanceModule,
    PlatformModule,
    BillingModule,
    AiModule,
    RateLimitModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule {}
