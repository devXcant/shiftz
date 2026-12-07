import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import { AuditService } from '../common/audit';
import { TenantContext } from '../common/decorators';
import { isManagementRole } from '../common/permissions';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { hashPassword, verifyPassword } from '../auth/password';
import { issueAccessToken } from '../auth/tokens';
import { assertLicenceCapacity } from '../subscriptions/capacity';
import { assertCanWrite } from '../subscriptions/subscription';
import { canGrantRoles, invitationState, InvitationUsage, needsEmployeeRecord, splitName } from './invitation-rules';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface CreateInvitationInput {
  roles: Role[];
  siteId?: string | null;
  maxUses?: number | null;
  expiresInHours?: number | null;
}

export interface AcceptInvitationInput {
  fullName: string;
  email: string;
  password?: string;
  phone?: string;
}

export function generateInviteCode(length = 10): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

export function generateEmployeeNumber(): string {
  return `EMP-${randomBytes(3).toString('hex').toUpperCase()}`;
}

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  async create(tenant: TenantContext, input: CreateInvitationInput) {
    if (!canGrantRoles(tenant.roles, input.roles)) {
      throw new ForbiddenException('Only an organisation owner can invite owners or administrators');
    }
    const expiresAt =
      input.expiresInHours && input.expiresInHours > 0 ? new Date(Date.now() + input.expiresInHours * 3600_000) : null;

    return this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, async (tx) => {
      if (input.siteId) {
        const site = await tx.site.findUnique({ where: { id: input.siteId }, select: { id: true } });
        if (!site) throw new BadRequestException('Site not found in this organisation');
      }
      const invitation = await tx.invitation.create({
        data: {
          organisationId: tenant.organisationId,
          code: generateInviteCode(),
          roles: input.roles,
          siteId: input.siteId ?? null,
          maxUses: input.maxUses ?? null,
          expiresAt,
          createdById: tenant.userId,
        },
      });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'invitation.created',
        entityType: 'invitation',
        entityId: invitation.id,
        metadata: { roles: input.roles, maxUses: input.maxUses ?? null, expiresAt },
      });
      return { ...invitation, joinUrl: joinUrl(invitation.code) };
    });
  }

  async list(tenant: TenantContext) {
    return this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, async (tx) => {
      const rows = await tx.invitation.findMany({
        where: { organisationId: tenant.organisationId },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r) => ({ ...r, joinUrl: joinUrl(r.code), state: invitationState(r, new Date()) }));
    });
  }

  async revoke(tenant: TenantContext, id: string) {
    return this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, async (tx) => {
      const existing = await tx.invitation.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException();
      const updated = await tx.invitation.update({ where: { id }, data: { revokedAt: new Date() } });
      await this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'invitation.revoked',
        entityType: 'invitation',
        entityId: id,
      });
      return updated;
    });
  }

  /** Public: shows only what the join page needs. Never reveals the tenant's member list. */
  async describe(code: string) {
    const row = await this.lookup(code);
    if (!row) throw new NotFoundException('This invitation link does not exist');
    const state = invitationState(usageOf(row), new Date());
    return {
      organisationName: row.organisation_name,
      roles: row.roles,
      state,
      valid: state === 'VALID',
    };
  }

  async accept(code: string, input: AcceptInvitationInput) {
    const row = await this.lookup(code);
    if (!row) throw new NotFoundException('This invitation link does not exist');
    const state = invitationState(usageOf(row), new Date());
    if (state !== 'VALID') throw new GoneException(messageFor(state));
    assertCanWrite({ status: row.organisation_status, trialEndsAt: row.trial_ends_at }, new Date());

    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    let userId: string;
    let passwordHash: string | null = null;

    if (existing) {
      if (!input.password) {
        throw new ConflictException('An account already exists for this email. Sign in with your password to join.');
      }
      if (!(await verifyPassword(input.password, existing.passwordHash))) {
        throw new UnauthorizedException('An account already exists for this email. The password is incorrect.');
      }
      userId = existing.id;
    } else {
      if (!input.password || input.password.length < 10) {
        throw new BadRequestException('Choose a password of at least 10 characters to create your account');
      }
      userId = randomUUID();
      passwordHash = await hashPassword(input.password);
    }

    const orgId = row.organisation_id;
    const roles = row.roles;
    const managementInvite = isManagementRole(roles);
    const membershipStatus = managementInvite || row.onboarding_policy === 'DIRECT_ACTIVATION' ? 'ACTIVE' : 'PENDING_APPROVAL';

    const result = await this.prisma.withContext({ orgId, userId }, async (tx) => {
      if (!existing) {
        await tx.user.create({
          data: {
            id: userId,
            email,
            passwordHash: passwordHash!,
            fullName: input.fullName.trim(),
            phone: input.phone ?? null,
          },
        });
      }

      const claimed = await tx.$queryRaw<{ id: string }[]>`
        UPDATE invitations SET uses = uses + 1
        WHERE id = ${row.invitation_id}::uuid
          AND revoked_at IS NULL
          AND (expires_at IS NULL OR expires_at > now())
          AND (max_uses IS NULL OR uses < max_uses)
        RETURNING id`;
      if (claimed.length === 0) throw new GoneException('This invitation has expired or has already been used');

      const dup = await tx.membership.findUnique({
        where: { organisationId_userId: { organisationId: orgId, userId } },
      });
      if (dup) throw new ConflictException('You are already a member of this organisation');

      if (membershipStatus === 'ACTIVE' && needsEmployeeRecord(roles)) {
        await assertLicenceCapacity(tx, orgId);
      }

      const membership = await tx.membership.create({
        data: { organisationId: orgId, userId, roles, status: membershipStatus },
      });

      if (needsEmployeeRecord(roles)) {
        const { firstName, lastName } = splitName(input.fullName);
        const employee = await tx.employee.create({
          data: {
            organisationId: orgId,
            membershipId: membership.id,
            employeeNumber: generateEmployeeNumber(),
            firstName,
            lastName,
            email,
            phone: input.phone ?? null,
            status: membershipStatus === 'ACTIVE' ? 'PENDING_ONBOARDING' : 'APPLICANT',
          },
        });
        if (row.site_id) {
          await tx.employeeSite.create({
            data: { organisationId: orgId, employeeId: employee.id, siteId: row.site_id },
          });
        }
      }

      await this.audit.record(tx, {
        organisationId: orgId,
        actorUserId: userId,
        action: 'invitation.accepted',
        entityType: 'membership',
        entityId: membership.id,
        metadata: { invitationId: row.invitation_id, status: membershipStatus },
      });

      const org = await tx.organisation.findUniqueOrThrow({ where: { id: orgId }, select: { name: true } });
      if (membershipStatus === 'PENDING_APPROVAL') {
        await this.email.enqueue(tx, {
          organisationId: orgId,
          to: email,
          template: 'application.received',
          data: { name: input.fullName.trim(), orgName: org.name },
          idempotencyKey: `application.received:${membership.id}`,
        });
        const reviewers = await tx.membership.findMany({
          where: { organisationId: orgId, status: 'ACTIVE', roles: { hasSome: [Role.OWNER, Role.ADMIN, Role.HR, Role.RECRUITER] } },
          include: { user: { select: { email: true } } },
        });
        for (const reviewer of reviewers) {
          await this.email.enqueue(tx, {
            organisationId: orgId,
            to: reviewer.user.email,
            template: 'application.hr_notice',
            data: { name: input.fullName.trim(), email, orgName: org.name },
            idempotencyKey: `application.hr_notice:${membership.id}:${reviewer.userId}`,
          });
        }
      } else {
        await this.email.enqueue(tx, {
          organisationId: orgId,
          to: email,
          template: 'account.welcome',
          data: { name: input.fullName.trim() },
          idempotencyKey: `account.welcome:${membership.id}`,
        });
      }

      return { membershipId: membership.id, membershipStatus };
    });

    return {
      organisationId: orgId,
      membershipId: result.membershipId,
      membershipStatus: result.membershipStatus,
      accessToken: issueAccessToken(userId),
    };
  }

  private async lookup(code: string) {
    const rows = await this.prisma.$queryRaw<InvitationLookupRow[]>`SELECT * FROM resolve_invitation(${code})`;
    return rows[0] ?? null;
  }
}

export interface InvitationLookupRow {
  revoked_at: Date | null;
  expires_at: Date | null;
  max_uses: number | null;
  uses: number;
  invitation_id: string;
  organisation_id: string;
  organisation_name: string;
  roles: Role[];
  site_id: string | null;
  onboarding_policy: 'DIRECT_ACTIVATION' | 'APPROVAL_REQUIRED';
  organisation_status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  trial_ends_at: Date;
}

function usageOf(row: InvitationLookupRow): InvitationUsage {
  return { revokedAt: row.revoked_at, expiresAt: row.expires_at, maxUses: row.max_uses, uses: row.uses };
}

function messageFor(state: string): string {
  switch (state) {
    case 'REVOKED':
      return 'This invitation has been withdrawn';
    case 'EXPIRED':
      return 'This invitation has expired. Ask the organisation for a new link.';
    case 'EXHAUSTED':
      return 'This invitation has already been used';
    default:
      return 'This invitation is not valid';
  }
}

export function joinUrl(code: string): string {
  return `${process.env.APP_BASE_URL ?? 'http://localhost:3000'}/join/${code}`;
}
