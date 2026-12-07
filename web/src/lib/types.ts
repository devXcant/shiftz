export type Role =
  | 'OWNER'
  | 'ADMIN'
  | 'HR'
  | 'RECRUITER'
  | 'AREA_MANAGER'
  | 'SUPERVISOR'
  | 'WORKER'
  | 'CLIENT';

export interface OrgMembership {
  organisationId: string;
  name: string;
  slug: string;
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  roles: Role[];
  membershipStatus: 'PENDING_APPROVAL' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  platformAdmin: boolean;
}

export interface Session {
  user: User;
  organisations: OrgMembership[];
}

export interface Employee {
  id: string;
  organisationId: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  jobTitle?: string | null;
  status: string;
  hourlyRatePence?: number | null;
  siaLicenceNo?: string | null;
  siaExpiresOn?: string | null;
  createdAt: string;
}

export interface Site {
  id: string;
  name: string;
  address?: string | null;
  instructions?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geofenceMetres?: number;
  client?: { id: string; name: string } | null;
}

export interface ShiftAssignment {
  id: string;
  employeeId: string;
  status: string;
  employee: Pick<Employee, 'id' | 'firstName' | 'lastName' | 'employeeNumber'>;
}

export interface Shift {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  breakMinutes: number;
  requiredHeadcount: number;
  status: string;
  site: { id: string; name: string };
  assignments: ShiftAssignment[];
}

export interface Invitation {
  id: string;
  code: string;
  roles: Role[];
  maxUses?: number | null;
  uses: number;
  expiresAt?: string | null;
  revokedAt?: string | null;
  state: 'VALID' | 'REVOKED' | 'EXPIRED' | 'EXHAUSTED';
  joinUrl: string;
}

export interface Applicant {
  id: string;
  status: string;
  roles: Role[];
  createdAt: string;
  user: { fullName: string; email: string; phone?: string | null };
  employee?: { id: string; status: string; employeeNumber: string } | null;
}

export interface AttendanceEvent {
  id: string;
  type: 'CLOCK_IN' | 'CLOCK_OUT' | 'BREAK_START' | 'BREAK_END';
  occurredAt: string;
  flags: string[];
  source: string;
  employee: Pick<Employee, 'firstName' | 'lastName' | 'employeeNumber'>;
}

export interface Timesheet {
  employee: Pick<Employee, 'id' | 'firstName' | 'lastName' | 'employeeNumber' | 'hourlyRatePence'>;
  days: {
    date: string;
    workedMinutes: number;
    breakMinutes: number;
    overtimeMinutes: number;
    anomalies: string[];
  }[];
}

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone?: string | null;
  address?: string | null;
  tradingName?: string | null;
  industry?: string | null;
  onboardingPolicy: 'DIRECT_ACTIVATION' | 'APPROVAL_REQUIRED';
  brandColour?: string | null;
  welcomeMessage?: string | null;
  status: string;
  plan: string;
}
