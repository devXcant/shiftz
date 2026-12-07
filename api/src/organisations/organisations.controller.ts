import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { AllowInactiveSubscription, AuthUser, CurrentUser, RequirePermissions, Tenant, TenantContext } from '../common/decorators';
import { parse } from '../common/validation';
import { Permission } from '../common/permissions';
import { OrganisationsService } from './organisations.service';

const createSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  slug: z.string().max(60).optional(),
  tradingName: z.string().max(120).optional(),
  registrationNo: z.string().max(40).optional(),
  industry: z.string().max(80).optional(),
  phone: z.string().max(32).optional(),
  address: z.string().max(300).optional(),
});

const settingsSchema = z
  .object({
    tradingName: z.string().max(120).nullable(),
    registrationNo: z.string().max(40).nullable(),
    industry: z.string().max(80).nullable(),
    phone: z.string().max(32).nullable(),
    address: z.string().max(300).nullable(),
    onboardingPolicy: z.enum(['DIRECT_ACTIVATION', 'APPROVAL_REQUIRED']),
    brandColour: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
    welcomeMessage: z.string().max(500).nullable(),
  })
  .partial();

@Controller()
export class OrganisationsController {
  constructor(private readonly orgs: OrganisationsService) {}

  @Post('organisations')
  create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.orgs.create(user.id, user.email, parse(createSchema, body));
  }

  @Get('orgs/:orgId')
  get(@Tenant() tenant: TenantContext) {
    return this.orgs.get(tenant);
  }

  @RequirePermissions(Permission.ORG_MANAGE)
  @Patch('orgs/:orgId/settings')
  updateSettings(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    return this.orgs.updateSettings(tenant, parse(settingsSchema, body));
  }

  @RequirePermissions(Permission.BILLING_MANAGE)
  @AllowInactiveSubscription()
  @Get('orgs/:orgId/subscription')
  subscription(@Tenant() tenant: TenantContext) {
    return this.orgs.subscription(tenant);
  }

  @RequirePermissions(Permission.AUDIT_READ)
  @Get('orgs/:orgId/audit')
  audit(@Tenant() tenant: TenantContext, @Query('limit') limit?: string) {
    const n = Math.min(Math.max(Number(limit ?? 100) || 100, 1), 500);
    return this.orgs.auditLog(tenant, n);
  }
}
