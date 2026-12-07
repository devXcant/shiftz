import { ForbiddenException, Injectable } from '@nestjs/common';
import { AttendanceType } from '@prisma/client';
import { TenantContext } from '../common/decorators';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceKind, buildTimesheet, evaluateFlags, Location, nextStateError, TimedEvent } from './rules';

export interface EventInput {
  clientEventId: string;
  kind: AttendanceKind;
  occurredAt: Date;
  shiftId?: string;
  location?: Location | null;
  offline?: boolean;
}

export type EventResult =
  | { clientEventId: string; status: 'recorded'; id: string; flags: string[] }
  | { clientEventId: string; status: 'duplicate' }
  | { clientEventId: string; status: 'rejected'; reason: string };

const MAX_FUTURE_SKEW_MS = 5 * 60_000;
const MAX_OFFLINE_AGE_MS = 14 * 24 * 3600_000;

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService, private readonly email: EmailService) {}

  private ctx(tenant: TenantContext) {
    return { orgId: tenant.organisationId, userId: tenant.userId };
  }

  /**
   * Accepts a batch of clock events (possibly queued offline on the device).
   * Each event is idempotent by clientEventId, so retried batches never double-record.
   * Events that break the state machine are rejected with a reason and not stored.
   */
  async recordEvents(tenant: TenantContext, events: EventInput[]): Promise<EventResult[]> {
    const now = Date.now();
    const sorted = [...events].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const employee = await tx.employee.findUnique({ where: { membershipId: tenant.membershipId } });
      if (!employee) throw new ForbiddenException('No employee record is linked to your membership');
      if (employee.status !== 'ACTIVE') throw new ForbiddenException('Only active employees can clock in or out');

      const results: EventResult[] = [];
      for (const ev of sorted) {
        const existing = await tx.attendanceEvent.findUnique({
          where: { organisationId_clientEventId: { organisationId: tenant.organisationId, clientEventId: ev.clientEventId } },
        });
        if (existing) {
          results.push({ clientEventId: ev.clientEventId, status: 'duplicate' });
          continue;
        }
        const t = ev.occurredAt.getTime();
        if (t > now + MAX_FUTURE_SKEW_MS) {
          results.push({ clientEventId: ev.clientEventId, status: 'rejected', reason: 'FUTURE_TIMESTAMP' });
          continue;
        }
        if (now - t > MAX_OFFLINE_AGE_MS) {
          results.push({ clientEventId: ev.clientEventId, status: 'rejected', reason: 'TOO_OLD' });
          continue;
        }

        const last = await tx.attendanceEvent.findFirst({
          where: { employeeId: employee.id, occurredAt: { lte: ev.occurredAt } },
          orderBy: [{ occurredAt: 'desc' }, { receivedAt: 'desc' }],
        });
        const lastKind = last ? (last.type as AttendanceKind) : null;
        const stateError = nextStateError(lastKind, ev.kind);
        if (stateError) {
          results.push({ clientEventId: ev.clientEventId, status: 'rejected', reason: stateError });
          continue;
        }

        let shiftStartsAt: Date | null = null;
        let site: { latitude: number | null; longitude: number | null; geofenceMetres: number } | null = null;
        let shiftId: string | null = null;
        if (ev.kind === 'CLOCK_IN' && !ev.shiftId) {
          results.push({ clientEventId: ev.clientEventId, status: 'rejected', reason: 'SHIFT_REQUIRED' });
          continue;
        }
        if (ev.shiftId) {
          const assignment = await tx.shiftAssignment.findFirst({
            where: { shiftId: ev.shiftId, employeeId: employee.id, status: { not: 'CANCELLED' } },
            include: { shift: { include: { site: true } } },
          });
          if (!assignment) {
            results.push({ clientEventId: ev.clientEventId, status: 'rejected', reason: 'NOT_ASSIGNED' });
            continue;
          }
          shiftId = assignment.shiftId;
          shiftStartsAt = assignment.shift.startsAt;
          site = assignment.shift.site;
        } else {
          const openIn = await tx.attendanceEvent.findFirst({
            where: { employeeId: employee.id, type: 'CLOCK_IN', occurredAt: { lte: ev.occurredAt } },
            orderBy: { occurredAt: 'desc' },
            include: { shift: { include: { site: true } } },
          });
          if (openIn?.shift) {
            shiftId = openIn.shift.id;
            site = openIn.shift.site;
          }
        }

        const flags = evaluateFlags({
          kind: ev.kind,
          occurredAt: ev.occurredAt,
          location: ev.location ?? null,
          site,
          shiftStartsAt: ev.kind === 'CLOCK_IN' ? shiftStartsAt : null,
        });

        const row = await tx.attendanceEvent.create({
          data: {
            organisationId: tenant.organisationId,
            employeeId: employee.id,
            shiftId,
            type: ev.kind as AttendanceType,
            occurredAt: ev.occurredAt,
            latitude: ev.location?.latitude ?? null,
            longitude: ev.location?.longitude ?? null,
            accuracyMetres: ev.location?.accuracyMetres ?? null,
            source: ev.offline ? 'OFFLINE_SYNC' : 'ONLINE',
            clientEventId: ev.clientEventId,
            flags,
          },
        });

        if (flags.includes('LATE')) {
          const [org, shift] = await Promise.all([
            tx.organisation.findUniqueOrThrow({ where: { id: tenant.organisationId }, select: { name: true } }),
            tx.shift.findUniqueOrThrow({ where: { id: shiftId! }, select: { title: true, startsAt: true } }),
          ]);
          await this.email.enqueue(tx, {
            organisationId: tenant.organisationId,
            to: employee.email,
            template: 'attendance.late',
            data: {
              name: employee.firstName,
              title: shift.title,
              startsAt: shift.startsAt.toUTCString(),
              orgName: org.name,
            },
            idempotencyKey: `attendance.late:${row.id}`,
          });
        }

        results.push({ clientEventId: ev.clientEventId, status: 'recorded', id: row.id, flags });
      }
      return results;
    });
  }

  async listEvents(tenant: TenantContext, from: Date, to: Date, employeeId?: string) {
    return this.prisma.withContext(this.ctx(tenant), (tx) =>
      tx.attendanceEvent.findMany({
        where: { occurredAt: { gte: from, lt: to }, ...(employeeId ? { employeeId } : {}) },
        orderBy: { occurredAt: 'desc' },
        take: 1000,
        include: { employee: { select: { firstName: true, lastName: true, employeeNumber: true } } },
      }),
    );
  }

  /** Workers may read only their own attendance stream to restore the clock state on a new device. */
  async listMyEvents(tenant: TenantContext, from: Date, to: Date) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const employee = await tx.employee.findUnique({
        where: { membershipId: tenant.membershipId },
        select: { id: true },
      });
      if (!employee) throw new ForbiddenException('No employee record is linked to your membership');
      return tx.attendanceEvent.findMany({
        where: { employeeId: employee.id, occurredAt: { gte: from, lt: to } },
        orderBy: { occurredAt: 'asc' },
        take: 500,
        select: {
          id: true,
          type: true,
          occurredAt: true,
          shiftId: true,
          flags: true,
          source: true,
          clientEventId: true,
        },
      });
    });
  }

  async timesheets(tenant: TenantContext, from: Date, to: Date) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const events = await tx.attendanceEvent.findMany({
        where: { occurredAt: { gte: from, lt: to } },
        orderBy: { occurredAt: 'asc' },
      });
      const employees = await tx.employee.findMany({
        where: { id: { in: [...new Set(events.map((e) => e.employeeId))] } },
        select: { id: true, firstName: true, lastName: true, employeeNumber: true, hourlyRatePence: true },
      });
      const byEmployee = new Map<string, TimedEvent[]>();
      for (const e of events) {
        const list = byEmployee.get(e.employeeId) ?? [];
        list.push({ kind: e.type as AttendanceKind, occurredAt: e.occurredAt });
        byEmployee.set(e.employeeId, list);
      }
      return employees.map((emp) => ({
        employee: emp,
        days: buildTimesheet(byEmployee.get(emp.id) ?? []),
      }));
    });
  }
}
