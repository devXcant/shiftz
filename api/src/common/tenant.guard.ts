import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { ALLOW_INACTIVE_KEY, PERMISSIONS_KEY } from './decorators';
import { Permission, permissionsFor } from './permissions';
import { isAccessible, isWritable } from '../subscriptions/subscription';
import { PaymentRequiredException } from './errors';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

/**
 * Enforces tenancy for every /orgs/:orgId route:
 *  1. the caller must hold an ACTIVE membership in that organisation,
 *  2. the membership's roles must grant the route's required permissions,
 *  3. the organisation's subscription must allow the operation.
 * Row-Level Security in PostgreSQL is the second, independent line of defence.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const orgId: string | undefined = req.params?.orgId;
    if (!orgId) return true;
    if (!UUID_RE.test(orgId)) throw new NotFoundException();

    const user = req.user as { id: string };
    const membership = await this.prisma.withContext({ orgId, userId: user.id }, (tx) =>
      tx.membership.findUnique({
        where: { organisationId_userId: { organisationId: orgId, userId: user.id } },
        include: { organisation: true },
      }),
    );

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException('You do not have an active membership in this organisation');
    }

    const handler = ctx.getHandler();
    const cls = ctx.getClass();
    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [handler, cls]) ?? [];
    const permissions = permissionsFor(membership.roles);
    if (!required.every((p) => permissions.has(p))) {
      throw new ForbiddenException('Your role does not allow this action');
    }

    const allowInactive = this.reflector.getAllAndOverride<boolean>(ALLOW_INACTIVE_KEY, [handler, cls]) ?? false;
    const org = membership.organisation;
    if (!allowInactive) {
      const now = new Date();
      if (!isAccessible(org)) {
        throw new ForbiddenException('This organisation is suspended. Contact Ayorshiftz support.');
      }
      if (WRITE_METHODS.includes(req.method) && !isWritable(org, now)) {
        throw new PaymentRequiredException(
          'Your subscription is not active. Your data is preserved; renew to make changes.',
        );
      }
    }

    req.tenant = {
      organisationId: org.id,
      membershipId: membership.id,
      userId: user.id,
      roles: membership.roles,
      permissions,
    };
    return true;
  }
}
