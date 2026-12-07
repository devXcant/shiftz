export type Role =
  | 'OWNER'
  | 'ADMIN'
  | 'HR'
  | 'RECRUITER'
  | 'AREA_MANAGER'
  | 'SUPERVISOR'
  | 'WORKER'
  | 'CLIENT';

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  platformAdmin: boolean;
}

export interface OrganisationMembership {
  organisationId: string;
  name: string;
  slug: string;
  status: string;
  roles: Role[];
  membershipStatus: 'PENDING_APPROVAL' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
}

export interface UserSession {
  user: User;
  organisations: OrganisationMembership[];
}

export interface Shift {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  breakMinutes: number;
  status: string;
  site: { id: string; name: string; address?: string | null; instructions?: string | null };
}

export interface ShiftAssignment {
  id: string;
  status: string;
  shift: Shift;
}

export type ClockEventType = 'CLOCK_IN' | 'CLOCK_OUT' | 'BREAK_START' | 'BREAK_END';

export interface OwnAttendanceEvent {
  id: string;
  type: ClockEventType;
  occurredAt: string;
  shiftId: string | null;
  flags: string[];
  source: string;
  clientEventId: string;
}

export interface AttendancePayload {
  clientEventId: string;
  kind: ClockEventType;
  occurredAt: string;
  shiftId?: string;
  location?: { latitude: number; longitude: number; accuracyMetres: number | null };
  offline?: boolean;
}
