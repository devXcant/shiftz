import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../common/audit';
import { TenantContext } from '../common/decorators';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { LICENSED_EMPLOYEE_STATUSES, PLANS, TRIAL_DAYS } from '../subscriptions/plans';
import { isAccessible, isWritable } from '../subscriptions/subscription';

export interface CreateOrganisationInput {
  name: string;
  email: string;
  slug?: string;
  tradingName?: string;
  registrationNo?: string;
  industry?: string;
  phone?: string;
  address?: string;
}

export interface UpdateSettingsInput {
  tradingName?: string | null;
  registrationNo?: string | null;
  industry?: string | null;
  phone?: string | null;
  address?: string | null;
  onboardingPolicy?: 'DIRECT_ACTIVATION' | 'APPROVAL_REQUIRED';
  brandColour?: string | null;
  welcomeMessage?: string | null;
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  async create(userId: string, userEmail: string, input: CreateOrganisationInput) {
    const slug = input.slug ? slugify(input.slug) : slugify(input.name);
    if (slug.length < 3) throw new ConflictException('Organisation name must produce a slug of at least 3 characters');
    const id = crypto.randomUUID();
    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

    try {
      return await this.prisma.withContext({ orgId: id, userId }, async (tx) => {
        const org = await tx.organisation.create({
          data: {
            id,
            name: input.name.trim(),
            slug,
            tradingName: input.tradingName ?? null,
            registrationNo: input.registrationNo ?? null,
            industry: input.industry ?? null,
            email: input.email.trim().toLowerCase(),
            phone: input.phone ?? null,
            address: input.address ?? null,
            status: 'TRIAL',
            plan: 'STARTER',
            trialEndsAt,
          },
        });
        await tx.membership.create({
          data: { organisationId: id, userId, roles: ['OWNER'], status: 'ACTIVE' },
        });
        await this.audit.record(tx, {
          organisationId: id,
          actorUserId: userId,
          action: 'organisation.created',
          entityType: 'organisation',
          entityId: id,
        });
        await this.email.enqueue(tx, {
          organisationId: id,
          to: userEmail,
          template: 'organisation.registered',
          data: { orgName: org.name, trialEndsAt: trialEndsAt.toDateString() },
          idempotencyKey: `organisation.registered:${id}`,
        });
        return org;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('That organisation URL is already taken. Choose a different slug.');
      }
      throw err;
    }
  }

  async get(tenant: TenantContext) {
    return this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, async (tx) => {
      const org = await tx.organisation.findUnique({ where: { id: tenant.organisationId } });
      if (!org) throw new NotFoundException();
      return org;
    });
  }

  async updateSettings(tenant: TenantContext, input: UpdateSettingsInput) {
    return this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, async (tx) => {
      const org = await tx.organisation.update({ where: { id: tenant.organisationId }, data: input });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'organisation.settings_updated',
        entityType: 'organisation',
        entityId: tenant.organisationId,
        metadata: { fields: Object.keys(input) },
      });
      return org;
    });
  }

  async subscription(tenant: TenantContext) {
    return this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, async (tx) => {
      const org = await tx.organisation.findUniqueOrThrow({ where: { id: tenant.organisationId } });
      const licensedEmployees = await tx.employee.count({
        where: { status: { in: [...LICENSED_EMPLOYEE_STATUSES] } },
      });
      const plan = PLANS[org.plan];
      const now = new Date();
      return {
        plan: org.plan,
        planName: plan.name,
        monthlyPricePence: plan.monthlyPricePence,
        status: org.status,
        trialEndsAt: org.trialEndsAt,
        writable: isAccessible(org) && isWritable(org, now),
        usage: {
          licensedEmployees,
          employeeLimit: plan.employeeLimit,
          storageLimitGb: plan.storageLimitGb,
        },
      };
    });
  }

  async auditLog(tenant: TenantContext, limit: number) {
    return this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, (tx) =>
      tx.auditLog.findMany({
        where: { organisationId: tenant.organisationId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
    );
  }
}
