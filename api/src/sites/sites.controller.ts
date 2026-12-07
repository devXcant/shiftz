import {Body, Controller, Get, Param, ParseUUIDPipe, Post} from '@nestjs/common';
import { z } from 'zod';
import { RequirePermissions, Tenant, TenantContext } from '../common/decorators';
import { Permission } from '../common/permissions';
import { parse } from '../common/validation';
import { SitesService } from './sites.service';

const siteSchema = z.object({
  name: z.string().min(2).max(120),
  address: z.string().max(300).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  geofenceMetres: z.number().int().min(20).max(2000).optional(),
  instructions: z.string().max(4000).optional(),
  clientId: z.string().uuid().optional(),
});

const clientSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().optional(),
});

const assignSchema = z.object({ employeeId: z.string().uuid() });

@Controller('orgs/:orgId')
export class SitesController {
  constructor(private readonly sites: SitesService) {}

  @RequirePermissions(Permission.SITES_WRITE)
  @Post('sites')
  createSite(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    return this.sites.createSite(tenant, parse(siteSchema, body));
  }

  @RequirePermissions(Permission.SITES_READ)
  @Get('sites')
  listSites(@Tenant() tenant: TenantContext) {
    return this.sites.listSites(tenant);
  }

  @RequirePermissions(Permission.SITES_WRITE)
  @Post('clients')
  createClient(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    return this.sites.createClient(tenant, parse(clientSchema, body));
  }

  @RequirePermissions(Permission.SITES_WRITE)
  @Post('sites/:siteId/employees')
  assign(@Tenant() tenant: TenantContext, @Param('siteId', ParseUUIDPipe) siteId: string, @Body() body: unknown) {
    const { employeeId } = parse(assignSchema, body);
    return this.sites.assignEmployee(tenant, siteId, employeeId);
  }
}
