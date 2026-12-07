import { Role } from '@prisma/client';

export const Permission = {
  ORG_MANAGE: 'org.manage',
  BILLING_MANAGE: 'billing.manage',
  INVITATIONS_MANAGE: 'invitations.manage',
  APPLICANTS_MANAGE: 'applicants.manage',
  EMPLOYEES_READ: 'employees.read',
  EMPLOYEES_WRITE: 'employees.write',
  SITES_READ: 'sites.read',
  SITES_WRITE: 'sites.write',
  SHIFTS_READ: 'shifts.read',
  SHIFTS_WRITE: 'shifts.write',
  ATTENDANCE_CLOCK: 'attendance.clock',
  ATTENDANCE_READ: 'attendance.read',
  ATTENDANCE_VERIFY: 'attendance.verify',
  TIMESHEETS_READ: 'timesheets.read',
  AUDIT_READ: 'audit.read',
  EMAIL_READ: 'email.read',
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

const ALL = Object.values(Permission) as Permission[];

/**
 * Permissions are derived from roles. A membership holds a SET of roles, so a
 * supervisor is a WORKER + SUPERVISOR and keeps worker capabilities.
 */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: ALL,
  ADMIN: ALL,
  HR: [
    Permission.EMPLOYEES_READ,
    Permission.EMPLOYEES_WRITE,
    Permission.INVITATIONS_MANAGE,
    Permission.APPLICANTS_MANAGE,
    Permission.SITES_READ,
    Permission.SHIFTS_READ,
    Permission.ATTENDANCE_READ,
    Permission.TIMESHEETS_READ,
  ],
  RECRUITER: [Permission.INVITATIONS_MANAGE, Permission.APPLICANTS_MANAGE, Permission.SITES_READ],
  AREA_MANAGER: [
    Permission.EMPLOYEES_READ,
    Permission.SITES_READ,
    Permission.SITES_WRITE,
    Permission.SHIFTS_READ,
    Permission.SHIFTS_WRITE,
    Permission.ATTENDANCE_READ,
    Permission.ATTENDANCE_VERIFY,
    Permission.TIMESHEETS_READ,
  ],
  SUPERVISOR: [
    Permission.EMPLOYEES_READ,
    Permission.SITES_READ,
    Permission.SHIFTS_READ,
    Permission.ATTENDANCE_READ,
    Permission.ATTENDANCE_VERIFY,
  ],
  WORKER: [Permission.ATTENDANCE_CLOCK],
  CLIENT: [],
};

export const MANAGEMENT_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.HR, Role.RECRUITER, Role.AREA_MANAGER];

export function permissionsFor(roles: Role[]): Set<Permission> {
  const set = new Set<Permission>();
  for (const role of roles) {
    for (const p of ROLE_PERMISSIONS[role] ?? []) set.add(p);
  }
  return set;
}

export function isManagementRole(roles: Role[]): boolean {
  return roles.some((r) => MANAGEMENT_ROLES.includes(r));
}
