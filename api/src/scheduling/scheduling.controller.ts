import {Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query} from '@nestjs/common';
import { z } from 'zod';
import { RequirePermissions, Tenant, TenantContext } from '../common/decorators';
import { Permission } from '../common/permissions';
import { parse } from '../common/validation';
import { parseRange } from '../common/range';
import { SchedulingService } from './scheduling.service';

const shiftSchema = z.object({
  siteId: z.string().uuid(),
  title: z.string().min(2).max(120),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  breakMinutes: z.number().int().min(0).max(240).optional(),
  requiredHeadcount: z.number().int().min(1).max(500).optional(),
});

const assignSchema = z.object({ employeeId: z.string().uuid() });

@Controller('orgs/:orgId')
export class SchedulingController {
  constructor(private readonly scheduling: SchedulingService) {}

  @RequirePermissions(Permission.SHIFTS_WRITE)
  @Post('shifts')
  create(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    const input = parse(shiftSchema, body);
    return this.scheduling.createShift(tenant, {
      ...input,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
    });
  }

  @RequirePermissions(Permission.SHIFTS_READ)
  @Get('shifts')
  list(@Tenant() tenant: TenantContext, @Query() query: { from?: string; to?: string; siteId?: string }) {
    const { from, to } = parseRange(query);
    return this.scheduling.listShifts(tenant, from, to, query.siteId);
  }

  @RequirePermissions(Permission.SHIFTS_WRITE)
  @Post('shifts/:shiftId/assign')
  assign(@Tenant() tenant: TenantContext, @Param('shiftId', ParseUUIDPipe) shiftId: string, @Body() body: unknown) {
    const { employeeId } = parse(assignSchema, body);
    return this.scheduling.assign(tenant, shiftId, employeeId);
  }

  @RequirePermissions(Permission.SHIFTS_WRITE)
  @Delete('shifts/:shiftId/assignments/:employeeId')
  cancel(
    @Tenant() tenant: TenantContext,
    @Param('shiftId', ParseUUIDPipe) shiftId: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.scheduling.cancelAssignment(tenant, shiftId, employeeId);
  }

  @Get('me/shifts')
  mine(@Tenant() tenant: TenantContext, @Query() query: { from?: string; to?: string }) {
    const { from, to } = parseRange(query);
    return this.scheduling.myShifts(tenant, from, to);
  }
}
