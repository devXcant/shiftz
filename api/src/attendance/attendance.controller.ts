import {Body, Controller, Get, HttpCode, Post, Query} from '@nestjs/common';
import { z } from 'zod';
import { RequirePermissions, Tenant, TenantContext } from '../common/decorators';
import { parseRange } from '../common/range';
import { Permission } from '../common/permissions';
import { parse } from '../common/validation';
import { AttendanceService } from './attendance.service';

const eventSchema = z.object({
  clientEventId: z.string().min(8).max(64),
  kind: z.enum(['CLOCK_IN', 'CLOCK_OUT', 'BREAK_START', 'BREAK_END']),
  occurredAt: z.string().datetime({ offset: true }),
  shiftId: z.string().uuid().optional(),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracyMetres: z.number().min(0).max(100000).nullable().optional(),
    })
    .nullable()
    .optional(),
  offline: z.boolean().optional(),
});

const batchSchema = z.object({ events: z.array(eventSchema).min(1).max(200) });

@Controller('orgs/:orgId/attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @RequirePermissions(Permission.ATTENDANCE_CLOCK)
  @Post('events')
  @HttpCode(200)
  record(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    const { events } = parse(batchSchema, body);
    return this.attendance.recordEvents(
      tenant,
      events.map((e) => ({
        clientEventId: e.clientEventId,
        kind: e.kind,
        occurredAt: new Date(e.occurredAt),
        shiftId: e.shiftId,
        location: e.location ?? null,
        offline: e.offline,
      })),
    );
  }

  @RequirePermissions(Permission.ATTENDANCE_READ)
  @Get()
  list(@Tenant() tenant: TenantContext, @Query() query: { from?: string; to?: string; employeeId?: string }) {
    const { from, to } = parseRange(query);
    return this.attendance.listEvents(tenant, from, to, query.employeeId);
  }

  @RequirePermissions(Permission.ATTENDANCE_CLOCK)
  @Get('me')
  mine(@Tenant() tenant: TenantContext, @Query() query: { from?: string; to?: string }) {
    const { from, to } = parseRange(query, 30);
    return this.attendance.listMyEvents(tenant, from, to);
  }
}

@Controller('orgs/:orgId/timesheets')
export class TimesheetsController {
  constructor(private readonly attendance: AttendanceService) {}

  @RequirePermissions(Permission.TIMESHEETS_READ)
  @Get()
  list(@Tenant() tenant: TenantContext, @Query() query: { from?: string; to?: string }) {
    const { from, to } = parseRange(query, 7);
    return this.attendance.timesheets(tenant, from, to);
  }
}
