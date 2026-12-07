import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { EmployeeStatus } from '@prisma/client';
import { AuditService } from '../common/audit';
import { TenantContext } from '../common/decorators';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertLicenceCapacity } from '../subscriptions/capacity';
import { LICENSED_EMPLOYEE_STATUSES } from '../subscriptions/plans';
import { generateEmployeeNumber } from '../invitations/invitations.service';
import { needsEmployeeRecord } from '../invitations/invitation-rules';

export interface CreateEmployeeInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  jobTitle?: string;
  status?: EmployeeStatus;
  hourlyRatePence?: number;
  siaLicenceNo?: string;
  siaExpiresOn?: string;
}

export interface UpdateEmployeeInput {
  status?: EmployeeStatus;
  jobTitle?: string | null;
  hourlyRatePence?: number | null;
  siaLicenceNo?: string | null;
  siaExpiresOn?: string | null;
  phone?: string | null;
}

const LICENSED = new Set<string>(LICENSED_EMPLOYEE_STATUSES);

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  private ctx(tenant: TenantContext) {
    return { orgId: tenant.organisationId, userId: tenant.userId };
  }

  async create(tenant: TenantContext, input: CreateEmployeeInput) {
    const status = input.status ?? 'PENDING_ONBOARDING';
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      if (LICENSED.has(status)) await assertLicenceCapacity(tx, tenant.organisationId);
      const employee = await tx.employee.create({
        data: {
          organisationId: tenant.organisationId,
          employeeNumber: generateEmployeeNumber(),
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone ?? null,
          jobTitle: input.jobTitle ?? null,
          status,
          hourlyRatePence: input.hourlyRatePence ?? null,
          siaLicenceNo: input.siaLicenceNo ?? null,
          siaExpiresOn: input.siaExpiresOn ? new Date(input.siaExpiresOn) : null,
        },
      });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'employee.created',
        entityType: 'employee',
        entityId: employee.id,
      });
      return employee;
    });
  }

  async list(tenant: TenantContext, filter: { status?: EmployeeStatus; q?: string }) {
    return this.prisma.withContext(this.ctx(tenant), (tx) =>
      tx.employee.findMany({
        where: {
          status: filter.status,
          ...(filter.q
            ? {
                OR: [
                  { firstName: { contains: filter.q, mode: 'insensitive' } },
                  { lastName: { contains: filter.q, mode: 'insensitive' } },
                  { employeeNumber: { contains: filter.q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        take: 500,
      }),
    );
  }

  async get(tenant: TenantContext, id: string) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const employee = await tx.employee.findUnique({
        where: { id },
        include: { employeeSites: { include: { site: { select: { id: true, name: true } } } } },
      });
      if (!employee) throw new NotFoundException();
      return employee;
    });
  }

  async update(tenant: TenantContext, id: string, input: UpdateEmployeeInput) {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const current = await tx.employee.findUnique({ where: { id } });
      if (!current) throw new NotFoundException();

      if (input.status && input.status !== current.status && LICENSED.has(input.status) && !LICENSED.has(current.status)) {
        await assertLicenceCapacity(tx, tenant.organisationId);
      }

      const updated = await tx.employee.update({
        where: { id },
        data: {
          status: input.status,
          jobTitle: input.jobTitle,
          hourlyRatePence: input.hourlyRatePence,
          siaLicenceNo: input.siaLicenceNo,
          phone: input.phone,
          siaExpiresOn:
            input.siaExpiresOn === undefined ? undefined : input.siaExpiresOn === null ? null : new Date(input.siaExpiresOn),
        },
      });

      if (input.status && input.status !== current.status) {
        await this.audit.record(tx, {
          organisationId: tenant.organisationId,
          actorUserId: tenant.userId,
          action: 'employee.status_changed',
          entityType: 'employee',
          entityId: id,
          metadata: { from: current.status, to: input.status },
        });
        const org = await tx.organisation.findUniqueOrThrow({ where: { id: tenant.organisationId }, select: { name: true } });
        await this.email.enqueue(tx, {
          organisationId: tenant.organisationId,
          to: updated.email,
          template: 'employee.status_changed',
          data: { name: updated.firstName, orgName: org.name, status: input.status.replace(/_/g, ' ').toLowerCase() },
          idempotencyKey: `employee.status_changed:${id}:${input.status}:${Date.now()}`,
        });
      }
      return updated;
    });
  }

  /** Applicants awaiting approval (membership status PENDING_APPROVAL). */
  async pendingApplicants(tenant: TenantContext) {
    return this.prisma.withContext(this.ctx(tenant), (tx) =>
      tx.membership.findMany({
        where: { organisationId: tenant.organisationId, status: 'PENDING_APPROVAL' },
        include: {
          user: { select: { fullName: true, email: true, phone: true } },
          employee: { select: { id: true, status: true, employeeNumber: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    );
  }

  async approveApplicant(tenant: TenantContext, membershipId: string) {
    return this.decideApplicant(tenant, membershipId, 'approve');
  }

  async rejectApplicant(tenant: TenantContext, membershipId: string) {
    return this.decideApplicant(tenant, membershipId, 'reject');
  }

  private async decideApplicant(tenant: TenantContext, membershipId: string, decision: 'approve' | 'reject') {
    return this.prisma.withContext(this.ctx(tenant), async (tx) => {
      const membership = await tx.membership.findUnique({
        where: { id: membershipId },
        include: { user: true, employee: true },
      });
      if (!membership) throw new NotFoundException();
      if (membership.status !== 'PENDING_APPROVAL') {
        throw new BadRequestException('This applicant is not awaiting a decision');
      }
      const org = await tx.organisation.findUniqueOrThrow({ where: { id: tenant.organisationId }, select: { name: true } });

      if (decision === 'approve') {
        if (needsEmployeeRecord(membership.roles)) await assertLicenceCapacity(tx, tenant.organisationId);
        await tx.membership.update({ where: { id: membershipId }, data: { status: 'ACTIVE' } });
        if (membership.employee) {
          await tx.employee.update({
            where: { id: membership.employee.id },
            data: { status: 'PENDING_ONBOARDING' },
          });
        }
      } else {
        await tx.membership.update({ where: { id: membershipId }, data: { status: 'REMOVED' } });
        if (membership.employee) {
          await tx.employee.update({ where: { id: membership.employee.id }, data: { status: 'ARCHIVED' } });
        }
      }

      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: `applicant.${decision}d`,
        entityType: 'membership',
        entityId: membershipId,
      });
      await this.email.enqueue(tx, {
        organisationId: tenant.organisationId,
        to: membership.user.email,
        template: decision === 'approve' ? 'application.approved' : 'application.rejected',
        data: { name: membership.user.fullName, orgName: org.name },
        idempotencyKey: `application.${decision}d:${membershipId}`,
      });
      return { membershipId, status: decision === 'approve' ? 'ACTIVE' : 'REMOVED' };
    });
  }

  async me(tenant: TenantContext) {
    return this.prisma.withContext(this.ctx(tenant), (tx) =>
      tx.employee.findUnique({
        where: { membershipId: tenant.membershipId },
        include: { employeeSites: { include: { site: { select: { id: true, name: true, address: true } } } } },
      }),
    );
  }
}
