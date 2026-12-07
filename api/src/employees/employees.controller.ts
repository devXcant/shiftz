import {Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query} from '@nestjs/common';
import { EmployeeStatus } from '@prisma/client';
import { z } from 'zod';
import { RequirePermissions, Tenant, TenantContext } from '../common/decorators';
import { Permission } from '../common/permissions';
import { parse } from '../common/validation';
import { EmployeesService } from './employees.service';

const statusEnum = z.nativeEnum(EmployeeStatus);

const createSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  email: z.string().email(),
  phone: z.string().max(32).optional(),
  jobTitle: z.string().max(120).optional(),
  status: statusEnum.optional(),
  hourlyRatePence: z.number().int().min(0).max(100000).optional(),
  siaLicenceNo: z.string().max(40).optional(),
  siaExpiresOn: z.string().date().optional(),
});

const updateSchema = z
  .object({
    status: statusEnum,
    jobTitle: z.string().max(120).nullable(),
    hourlyRatePence: z.number().int().min(0).max(100000).nullable(),
    siaLicenceNo: z.string().max(40).nullable(),
    siaExpiresOn: z.string().date().nullable(),
    phone: z.string().max(32).nullable(),
  })
  .partial();

@Controller('orgs/:orgId')
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @RequirePermissions(Permission.EMPLOYEES_WRITE)
  @Post('employees')
  create(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    return this.employees.create(tenant, parse(createSchema, body));
  }

  @RequirePermissions(Permission.EMPLOYEES_READ)
  @Get('employees')
  list(@Tenant() tenant: TenantContext, @Query('status') status?: string, @Query('q') q?: string) {
    const parsed = status ? parse(statusEnum, status) : undefined;
    return this.employees.list(tenant, { status: parsed, q: q?.slice(0, 80) });
  }

  @RequirePermissions(Permission.EMPLOYEES_READ)
  @Get('employees/:id')
  get(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.employees.get(tenant, id);
  }

  @RequirePermissions(Permission.EMPLOYEES_WRITE)
  @Patch('employees/:id')
  update(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.employees.update(tenant, id, parse(updateSchema, body));
  }

  @Get('me/employee')
  me(@Tenant() tenant: TenantContext) {
    return this.employees.me(tenant);
  }

  @RequirePermissions(Permission.APPLICANTS_MANAGE)
  @Get('memberships/pending')
  pending(@Tenant() tenant: TenantContext) {
    return this.employees.pendingApplicants(tenant);
  }

  @RequirePermissions(Permission.APPLICANTS_MANAGE)
  @Post('memberships/:membershipId/approve')
  @HttpCode(200)
  approve(@Tenant() tenant: TenantContext, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
    return this.employees.approveApplicant(tenant, membershipId);
  }

  @RequirePermissions(Permission.APPLICANTS_MANAGE)
  @Post('memberships/:membershipId/reject')
  @HttpCode(200)
  reject(@Tenant() tenant: TenantContext, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
    return this.employees.rejectApplicant(tenant, membershipId);
  }
}
