import type { Role } from './types';

const MANAGEMENT: Role[] = ['OWNER', 'ADMIN', 'HR', 'RECRUITER', 'AREA_MANAGER'];

export function isManagementRole(roles: Role[]): boolean {
  return roles.some((role) => MANAGEMENT.includes(role));
}

export function can(roles: Role[], permission: string): boolean {
  const permissions: Record<Role, string[]> = {
    OWNER: ['*'],
    ADMIN: ['*'],
    HR: ['employees.read', 'employees.write', 'invitations.manage', 'applicants.manage', 'sites.read', 'shifts.read', 'attendance.read', 'timesheets.read'],
    RECRUITER: ['invitations.manage', 'applicants.manage', 'sites.read'],
    AREA_MANAGER: ['employees.read', 'sites.read', 'sites.write', 'shifts.read', 'shifts.write', 'attendance.read', 'attendance.verify', 'timesheets.read'],
    SUPERVISOR: ['employees.read', 'sites.read', 'shifts.read', 'attendance.read', 'attendance.verify'],
    WORKER: ['attendance.clock'],
    CLIENT: [],
  };
  return roles.some((role) => permissions[role].includes('*') || permissions[role].includes(permission));
}
