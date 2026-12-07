import { Role } from '@prisma/client';

export interface InvitationUsage {
  revokedAt: Date | null;
  expiresAt: Date | null;
  maxUses: number | null;
  uses: number;
}

export type InvitationState = 'VALID' | 'REVOKED' | 'EXPIRED' | 'EXHAUSTED';

export function invitationState(row: InvitationUsage, now: Date): InvitationState {
  if (row.revokedAt) return 'REVOKED';
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  if (row.maxUses !== null && row.uses >= row.maxUses) return 'EXHAUSTED';
  return 'VALID';
}

/** Only an OWNER may create other owners or administrators. */
export function canGrantRoles(actorRoles: Role[], requested: Role[]): boolean {
  const privileged: Role[] = [Role.OWNER, Role.ADMIN];
  if (!requested.some((r) => privileged.includes(r))) return true;
  return actorRoles.includes(Role.OWNER);
}

/** Roles that consume a licensed employee slot and need an employee record. */
export function needsEmployeeRecord(roles: Role[]): boolean {
  return roles.includes(Role.WORKER) || roles.includes(Role.SUPERVISOR);
}

export function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts.shift() ?? '';
  return { firstName, lastName: parts.join(' ') || '-' };
}
