import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Permission } from './permissions';

export const IS_PUBLIC_KEY = 'isPublic';
export const PERMISSIONS_KEY = 'permissions';
export const ALLOW_INACTIVE_KEY = 'allowInactive';

/** Route does not require an authenticated user. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Caller must hold every listed permission in the organisation given by :orgId. */
export const RequirePermissions = (...permissions: Permission[]) => SetMetadata(PERMISSIONS_KEY, permissions);

/** Route stays reachable when the organisation's subscription is not active (e.g. billing pages). */
export const AllowInactiveSubscription = () => SetMetadata(ALLOW_INACTIVE_KEY, true);

export interface AuthUser {
  id: string;
  email: string;
  platformAdmin: boolean;
}

export interface TenantContext {
  organisationId: string;
  membershipId: string;
  userId: string;
  roles: Role[];
  permissions: Set<Permission>;
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

export const Tenant = createParamDecorator((_data: unknown, ctx: ExecutionContext): TenantContext => {
  return ctx.switchToHttp().getRequest().tenant;
});
