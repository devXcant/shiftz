import {Body, Controller, Get, Param, ParseUUIDPipe, Post} from '@nestjs/common';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { RequirePermissions, Tenant, TenantContext } from '../common/decorators';
import { Permission } from '../common/permissions';
import { parse } from '../common/validation';
import { InvitationsService } from './invitations.service';

const createSchema = z.object({
  roles: z.array(z.nativeEnum(Role)).min(1).max(4).default(['WORKER']),
  siteId: z.string().uuid().nullable().optional(),
  maxUses: z.number().int().min(1).max(10000).nullable().optional(),
  expiresInHours: z.number().int().min(1).max(24 * 90).nullable().optional(),
});

@Controller('orgs/:orgId/invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @RequirePermissions(Permission.INVITATIONS_MANAGE)
  @Post()
  create(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    return this.invitations.create(tenant, parse(createSchema, body));
  }

  @RequirePermissions(Permission.INVITATIONS_MANAGE)
  @Get()
  list(@Tenant() tenant: TenantContext) {
    return this.invitations.list(tenant);
  }

  @RequirePermissions(Permission.INVITATIONS_MANAGE)
  @Post(':id/revoke')
  revoke(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.invitations.revoke(tenant, id);
  }
}
