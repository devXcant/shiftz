import { BadRequestException, ConflictException, Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { AuditService } from '../common/audit';
import { TenantContext } from '../common/decorators';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { findConflicts, ShiftWindow } from './rules';

export interface CreateShiftInput {
  siteId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  breakMinutes?: number;
  requiredHeadcount?: number;
}

const MAX_SHIFT_HOURS = 24;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  private ctx(tenant: TenantContext) {
    return { orgId: tenant.organisationId, userId: tenant.userId };
  }

  async createShift(tenant: TenantContext, input: CreateShiftInput) {
    const durationH = (input.endsAt.getTime() - input.startsAt.getTime()) / 3600_000;
    if (!(durationH > 0)) throw new BadRequestException('Shift end must be after shift start');
    if (durationH > MAX_SHIFT_HOURS) throw new BadRequestException(`Shifts cannot exceed ${MAX_SHIFT_HOURS} hours`);
    const breakMinutes = input.breakMinutes ?? 0;
    if (breakMinutes < 0 || breakMinutes > durationH * 60) throw new BadRequestException('Break length is invalid');

    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const site = await tx.site.findUnique({ where: { id: input.siteId }, select: { id: true } });
      if (!site) throw new BadRequestException('Site not found in this organisation');
      const shift = await tx.shift.create({
        data: {
          organisationId: tenant.organisationId,
          siteId: input.siteId,
          title: input.title.trim(),
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          breakMinutes,
          requiredHeadcount: input.requiredHeadcount ?? 1,
        },
      });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'shift.created',
        entityType: 'shift',
        entityId: shift.id,
      });
      return shift;
    });
  }

  async listShifts(tenant: TenantContext, from: Date, to: Date, siteId?: string) {
    return this.prisma.withContext(this.ctx(tenant), (tx) =>
      tx.shift.findMany({
        where: { startsAt: { gte: from, lt: to }, ...(siteId ? { siteId } : {}) },
        orderBy: { startsAt: 'asc' },
        include: {
          site: { select: { id: true, name: true } },
          assignments: {
            where: { status: { not: 'CANCELLED' } },
            include: { employee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } } },
          },
        },
      }),
    );
  }

  async assign(tenant: TenantContext, shiftId: string, employeeId: string) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const shift = await tx.shift.findUnique({ where: { id: shiftId } });
      if (!shift) throw new NotFoundException('Shift not found');
      if (shift.status === 'CANCELLED') throw new BadRequestException('Shift has been cancelled');
      const employee = await tx.employee.findUnique({ where: { id: employeeId } });
      if (!employee) throw new NotFoundException('Employee not found');
      if (employee.status !== 'ACTIVE') {
        throw new ConflictException({ message: 'Employee is not active', conflicts: [{ type: 'INACTIVE', message: `Status is ${employee.status}` }] });
      }

      const existingAssignments = await tx.shiftAssignment.findMany({
        where: {
          employeeId,
          status: { not: 'CANCELLED' },
          shift: { startsAt: { gte: new Date(shift.startsAt.getTime() - 7 * DAY_MS), lt: new Date(shift.endsAt.getTime() + 7 * DAY_MS) } },
        },
        include: { shift: true },
      });
      const siblingCount = await tx.shiftAssignment.count({ where: { shiftId, status: { not: 'CANCELLED' } } });
      if (existingAssignments.some((a) => a.shiftId === shiftId)) {
        throw new ConflictException('Employee is already assigned to this shift');
      }
      if (siblingCount >= shift.requiredHeadcount) {
        throw new ConflictException({ message: 'Shift is already fully staffed', conflicts: [{ type: 'SHIFT_FULL', message: 'No open positions' }] });
      }

      const candidate: ShiftWindow = { id: shift.id, startsAt: shift.startsAt, endsAt: shift.endsAt, breakMinutes: shift.breakMinutes };
      const existing: ShiftWindow[] = existingAssignments.map((a) => a.shift);
      const conflicts = findConflicts(candidate, existing, { licenceExpiresOn: employee.siaExpiresOn });
      if (conflicts.length > 0) {
        throw new ConflictException({ message: 'Assignment blocked by scheduling rules', conflicts });
      }

      const assignment = await tx.shiftAssignment.create({
        data: { organisationId: tenant.organisationId, shiftId, employeeId, status: 'ASSIGNED' },
      });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'shift.assigned',
        entityType: 'shift_assignment',
        entityId: assignment.id,
        metadata: { shiftId, employeeId },
      });
      const [site, org] = await Promise.all([
        tx.site.findUniqueOrThrow({ where: { id: shift.siteId }, select: { name: true } }),
        tx.organisation.findUniqueOrThrow({ where: { id: tenant.organisationId }, select: { name: true } }),
      ]);
      await this.email.enqueue(tx, {
        organisationId: tenant.organisationId,
        to: employee.email,
        template: 'shift.assigned',
        data: {
          name: employee.firstName,
          title: shift.title,
          siteName: site.name,
          startsAt: shift.startsAt.toUTCString(),
          endsAt: shift.endsAt.toUTCString(),
          orgName: org.name,
        },
        idempotencyKey: `shift.assigned:${shiftId}:${employeeId}`,
      });
      return assignment;
    });
  }

  async cancelAssignment(tenant: TenantContext, shiftId: string, employeeId: string) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const assignment = await tx.shiftAssignment.findUnique({
        where: { shiftId_employeeId: { shiftId, employeeId } },
      });
      if (!assignment) throw new NotFoundException();
      const updated = await tx.shiftAssignment.update({
        where: { id: assignment.id },
        data: { status: 'CANCELLED' },
      });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'shift.assignment_cancelled',
        entityType: 'shift_assignment',
        entityId: assignment.id,
      });
      return updated;
    });
  }

  /** Self-service: the signed-in user's own shifts in this organisation. */
  async myShifts(tenant: TenantContext, from: Date, to: Date) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const employee = await tx.employee.findUnique({ where: { membershipId: tenant.membershipId }, select: { id: true } });
      if (!employee) throw new ForbiddenException('No employee record is linked to your membership');
      return tx.shiftAssignment.findMany({
        where: { employeeId: employee.id, status: { not: 'CANCELLED' }, shift: { startsAt: { gte: from, lt: to } } },
        include: { shift: { include: { site: { select: { name: true, address: true, instructions: true } } } } },
        orderBy: { shift: { startsAt: 'asc' } },
      });
    });
  }
}
