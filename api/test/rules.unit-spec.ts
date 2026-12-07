import { findConflicts, ShiftWindow, weekStartUtc } from '../src/scheduling/rules';
import { buildTimesheet, distanceMetres, evaluateFlags, nextStateError } from '../src/attendance/rules';
import { permissionsFor, Permission } from '../src/common/permissions';
import { invitationState, canGrantRoles, needsEmployeeRecord, splitName } from '../src/invitations/invitation-rules';
import { hashPassword, verifyPassword } from '../src/auth/password';
import { generateInviteCode } from '../src/invitations/invitations.service';
import { retryDelayMs } from '../src/email/email.service';
import { renderEmail, escapeHtml } from '../src/email/templates';
import { isWritable, isAccessible } from '../src/subscriptions/subscription';

const H = 3600_000;
const d = (iso: string) => new Date(iso);
const shift = (id: string, start: string, end: string, breakMinutes = 0): ShiftWindow => ({
  id,
  startsAt: d(start),
  endsAt: d(end),
  breakMinutes,
});

describe('scheduling rules', () => {
  it('flags overlapping shifts', () => {
    const existing = [shift('a', '2026-12-07T08:00:00Z', '2026-12-07T16:00:00Z')];
    const c = findConflicts(shift('b', '2026-12-07T12:00:00Z', '2026-12-07T20:00:00Z'), existing);
    expect(c.map((x) => x.type)).toContain('OVERLAP');
  });

  it('enforces 11 hours rest between shifts', () => {
    const existing = [shift('a', '2026-12-07T06:00:00Z', '2026-12-07T14:00:00Z')];
    const tooSoon = findConflicts(shift('b', '2026-12-07T22:00:00Z', '2026-12-08T06:00:00Z'), existing);
    expect(tooSoon.map((x) => x.type)).toEqual(['REST_PERIOD']);
    const ok = findConflicts(shift('c', '2026-12-08T01:00:00Z', '2026-12-08T09:00:00Z'), existing);
    expect(ok).toEqual([]);
  });

  it('caps weekly paid hours at 48 by default and subtracts breaks', () => {
    const existing = [
      shift('a', '2026-12-07T06:00:00Z', '2026-12-07T18:00:00Z'), // 12h
      shift('b', '2026-12-08T06:00:00Z', '2026-12-08T18:00:00Z'), // 12h
      shift('c', '2026-12-09T06:00:00Z', '2026-12-09T18:00:00Z'), // 12h
    ];
    const over = findConflicts(shift('d', '2026-12-10T06:00:00Z', '2026-12-10T19:00:00Z'), existing); // 13h = 49h total
    expect(over.map((x) => x.type)).toContain('WEEKLY_HOURS');
    const withBreaks = findConflicts(
      shift('d', '2026-12-10T06:00:00Z', '2026-12-10T19:00:00Z', 60), // 13h minus 1h break = 12h paid, total 48h
      existing,
    );
    expect(withBreaks.map((x) => x.type)).not.toContain('WEEKLY_HOURS');
  });

  it('blocks shifts that run past an SIA licence expiry', () => {
    const c = findConflicts(shift('x', '2026-12-07T08:00:00Z', '2026-12-07T20:00:00Z'), [], {
      licenceExpiresOn: d('2026-12-07T00:00:00Z'),
    });
    expect(c.map((x) => x.type)).toEqual(['LICENCE_EXPIRED']);
  });

  it('computes ISO week start on Monday in UTC', () => {
    expect(weekStartUtc(d('2026-12-06T12:00:00Z')).toISOString()).toBe('2026-11-30T00:00:00.000Z');
    expect(weekStartUtc(d('2026-12-07T12:00:00Z')).toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });
});

describe('attendance rules', () => {
  const site = { latitude: 51.5074, longitude: -0.1278, geofenceMetres: 150 };

  it('computes distance between points', () => {
    const london = { latitude: 51.5074, longitude: -0.1278 };
    const paris = { latitude: 48.8566, longitude: 2.3522 };
    expect(distanceMetres(london, paris) / 1000).toBeGreaterThan(335);
    expect(distanceMetres(london, london)).toBeCloseTo(0, 5);
  });

  it('flags lateness only beyond the grace period', () => {
    const start = d('2026-12-07T08:00:00Z');
    expect(evaluateFlags({ kind: 'CLOCK_IN', occurredAt: d('2026-12-07T08:04:00Z'), shiftStartsAt: start })).toEqual([]);
    expect(evaluateFlags({ kind: 'CLOCK_IN', occurredAt: d('2026-12-07T08:09:00Z'), shiftStartsAt: start })).toEqual(['LATE']);
    expect(evaluateFlags({ kind: 'CLOCK_OUT', occurredAt: d('2026-12-07T08:09:00Z'), shiftStartsAt: start })).toEqual([]);
  });

  it('flags missing location and out-of-geofence clock-ins for review', () => {
    const t = d('2026-12-07T08:00:00Z');
    expect(evaluateFlags({ kind: 'CLOCK_IN', occurredAt: t, site, location: null })).toEqual(['MISSING_LOCATION']);
    const far = { latitude: 51.6, longitude: -0.1278, accuracyMetres: 10 };
    expect(evaluateFlags({ kind: 'CLOCK_IN', occurredAt: t, site, location: far })).toEqual(['OUTSIDE_GEOFENCE']);
    const near = { latitude: 51.5076, longitude: -0.1278, accuracyMetres: 10 };
    expect(evaluateFlags({ kind: 'CLOCK_IN', occurredAt: t, site, location: near })).toEqual([]);
  });

  it('does not penalise a noisy fix when accuracy explains the distance', () => {
    const t = d('2026-12-07T08:00:00Z');
    const noisy = { latitude: 51.5095, longitude: -0.1278, accuracyMetres: 120 };
    expect(evaluateFlags({ kind: 'CLOCK_IN', occurredAt: t, site, location: noisy })).not.toContain('OUTSIDE_GEOFENCE');
  });

  it('enforces the clock state machine', () => {
    expect(nextStateError(null, 'CLOCK_IN')).toBeNull();
    expect(nextStateError('CLOCK_IN', 'CLOCK_IN')).toBe('ALREADY_CLOCKED_IN');
    expect(nextStateError('CLOCK_OUT', 'CLOCK_OUT')).toBe('NOT_CLOCKED_IN');
    expect(nextStateError('CLOCK_IN', 'BREAK_START')).toBeNull();
    expect(nextStateError('BREAK_START', 'CLOCK_OUT')).toBeNull();
    expect(nextStateError('BREAK_START', 'BREAK_START')).toBe('NOT_CLOCKED_IN');
    expect(nextStateError('CLOCK_IN', 'BREAK_END')).toBe('NOT_ON_BREAK');
  });

  it('builds timesheets with breaks, overtime and anomalies', () => {
    const days = buildTimesheet([
      { kind: 'CLOCK_IN', occurredAt: d('2026-12-07T08:00:00Z') },
      { kind: 'BREAK_START', occurredAt: d('2026-12-07T12:00:00Z') },
      { kind: 'BREAK_END', occurredAt: d('2026-12-07T12:30:00Z') },
      { kind: 'CLOCK_OUT', occurredAt: d('2026-12-07T18:30:00Z') },
      { kind: 'CLOCK_IN', occurredAt: d('2026-12-08T08:00:00Z') },
    ]);
    expect(days[0]).toMatchObject({ date: '2026-12-07', workedMinutes: 600, breakMinutes: 30, overtimeMinutes: 120, anomalies: [] });
    expect(days[1]).toMatchObject({ date: '2026-12-08', workedMinutes: 0, anomalies: ['OPEN_CLOCK_IN'] });
  });

  it('reports clock-out without clock-in as an anomaly instead of inventing hours', () => {
    const days = buildTimesheet([{ kind: 'CLOCK_OUT', occurredAt: d('2026-12-07T18:00:00Z') }]);
    expect(days[0]).toMatchObject({ workedMinutes: 0, anomalies: ['CLOCK_OUT_WITHOUT_CLOCK_IN'] });
  });
});

describe('permissions', () => {
  it('lets a supervisor keep worker capabilities and gain supervisory ones', () => {
    const p = permissionsFor(['WORKER', 'SUPERVISOR']);
    expect(p.has(Permission.ATTENDANCE_CLOCK)).toBe(true);
    expect(p.has(Permission.ATTENDANCE_VERIFY)).toBe(true);
    expect(p.has(Permission.SHIFTS_WRITE)).toBe(false);
  });

  it('gives workers no management permissions', () => {
    const p = permissionsFor(['WORKER']);
    expect([...p]).toEqual([Permission.ATTENDANCE_CLOCK]);
  });

  it('only owners can grant owner or admin roles', () => {
    expect(canGrantRoles(['ADMIN'], ['OWNER'])).toBe(false);
    expect(canGrantRoles(['ADMIN'], ['HR'])).toBe(true);
    expect(canGrantRoles(['OWNER'], ['ADMIN'])).toBe(true);
  });

  it('creates employee records only for worker-type roles', () => {
    expect(needsEmployeeRecord(['HR'])).toBe(false);
    expect(needsEmployeeRecord(['SUPERVISOR', 'WORKER'])).toBe(true);
  });
});

describe('invitations', () => {
  it('derives state from revocation, expiry and use count', () => {
    const now = d('2026-12-04T12:00:00Z');
    const base = { revokedAt: null, expiresAt: null, maxUses: null, uses: 0 };
    expect(invitationState(base, now)).toBe('VALID');
    expect(invitationState({ ...base, revokedAt: now }, now)).toBe('REVOKED');
    expect(invitationState({ ...base, expiresAt: d('2026-12-04T11:59:59Z') }, now)).toBe('EXPIRED');
    expect(invitationState({ ...base, maxUses: 1, uses: 1 }, now)).toBe('EXHAUSTED');
  });

  it('generates unambiguous 10 character codes', () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^[A-HJ-KM-NP-Z2-9]{10}$/);
    expect(generateInviteCode()).not.toBe(code);
  });

  it('splits names', () => {
    expect(splitName('Ada Lovelace King')).toEqual({ firstName: 'Ada', lastName: 'Lovelace King' });
    expect(splitName('Cher')).toEqual({ firstName: 'Cher', lastName: '-' });
  });
});

describe('passwords', () => {
  it('hashes with a salt and verifies only the right password', async () => {
    const hash = await hashPassword('a-long-passphrase');
    expect(hash).not.toContain('a-long-passphrase');
    expect(await verifyPassword('a-long-passphrase', hash)).toBe(true);
    expect(await verifyPassword('wrong-passphrase', hash)).toBe(false);
    expect(await hashPassword('a-long-passphrase')).not.toBe(hash);
  });
});

describe('email rules', () => {
  it('backs off exponentially with a cap', () => {
    expect(retryDelayMs(1)).toBe(120_000);
    expect(retryDelayMs(2)).toBe(240_000);
    expect(retryDelayMs(30)).toBe(6 * H);
  });

  it('escapes user-supplied content in HTML bodies', () => {
    const { html, subject } = renderEmail('account.welcome', { name: '<script>alert(1)</script>' }, { orgName: 'ABC & Sons' });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('ABC &amp; Sons');
    expect(subject).toBe('Welcome to Ayorshiftz');
    expect(escapeHtml(`"'&`)).toBe('&quot;&#39;&amp;');
  });

  it('ignores invalid brand colours', () => {
    const { html } = renderEmail('account.welcome', { name: 'A' }, { orgName: 'X', brandColour: 'red; background:url(x)' });
    expect(html).toContain('#0B1F3A');
  });
});

describe('subscription state', () => {
  const now = d('2026-12-04T12:00:00Z');
  it('allows writes during trial and grace, blocks after expiry or suspension', () => {
    expect(isWritable({ status: 'TRIAL', trialEndsAt: d('2026-12-10T00:00:00Z') }, now)).toBe(true);
    expect(isWritable({ status: 'TRIAL', trialEndsAt: d('2026-12-01T00:00:00Z') }, now)).toBe(false);
    expect(isWritable({ status: 'PAST_DUE', trialEndsAt: d('2026-12-01T00:00:00Z') }, now)).toBe(true);
    expect(isWritable({ status: 'SUSPENDED', trialEndsAt: d('2026-12-20T00:00:00Z') }, now)).toBe(false);
    expect(isAccessible({ status: 'SUSPENDED', trialEndsAt: now })).toBe(false);
  });
});
