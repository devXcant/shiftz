import { activeEmployeeOf, createHarness, createOrg, registerUser, TestHarness, TestUser } from './helpers';

const MIN = 60_000;

describe('scheduling, attendance and timesheets', () => {
  let h: TestHarness;
  let owner: TestUser;
  let org: { id: string; name: string };
  let siteId: string;
  let w1: { user: TestUser; employeeId: string };
  let w2: { user: TestUser; employeeId: string };
  const base = Date.now() - 30 * MIN;
  const at = (offsetMinutes: number) => new Date(base + offsetMinutes * MIN).toISOString();
  const inside = { latitude: 51.5074, longitude: -0.1278, accuracyMetres: 8 };
  let s1: string;
  let s2Overlap: string;
  let s3Rest: string;
  let s4Late: string;

  beforeAll(async () => {
    h = await createHarness();
    owner = await registerUser(h, 'ops');
    org = await createOrg(h, owner, 'Thames Guard');

    const site = await h.call('post', `/orgs/${org.id}/sites`, owner.token, {
      name: 'Canary Wharf Tower',
      address: '1 Canada Square, London',
      latitude: 51.5074,
      longitude: -0.1278,
      geofenceMetres: 150,
    });
    expect(site.status).toBe(201);
    siteId = site.body.id;

    w1 = await activeEmployeeOf(h, org.id, owner, 'guard-one');
    w2 = await activeEmployeeOf(h, org.id, owner, 'guard-two');

    const mk = async (title: string, start: number, end: number) => {
      const res = await h.call('post', `/orgs/${org.id}/shifts`, owner.token, {
        siteId,
        title,
        startsAt: at(start),
        endsAt: at(end),
        breakMinutes: 0,
      });
      expect(res.status).toBe(201);
      return res.body.id as string;
    };
    s1 = await mk('Day shift', -2, 8 * 60 - 2);
    s2Overlap = await mk('Overlapping', 60, 5 * 60);
    s3Rest = await mk('Too soon after', 8 * 60 + 2 + 5 * 60, 8 * 60 + 2 + 13 * 60);
    s4Late = await mk('Late starter', -60, 8 * 60);
  });

  afterAll(() => h.close());

  it('rejects shifts that end before they start', async () => {
    const res = await h.call('post', `/orgs/${org.id}/shifts`, owner.token, {
      siteId,
      title: 'Backwards',
      startsAt: '2027-02-01T16:00:00Z',
      endsAt: '2027-02-01T08:00:00Z',
    });
    expect(res.status).toBe(400);
  });

  it('assigns a worker to a shift and queues the assignment email', async () => {
    const res = await h.call('post', `/orgs/${org.id}/shifts/${s1}/assign`, owner.token, { employeeId: w1.employeeId });
    expect(res.status).toBe(201);
    const mail = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUnique({ where: { idempotencyKey: `shift.assigned:${s1}:${w1.employeeId}` } }),
    );
    expect(mail?.toAddress).toContain('@example.test');
    expect(mail?.template).toBe('shift.assigned');
  });

  it('blocks an overlapping assignment and reports the conflict', async () => {
    const res = await h.call('post', `/orgs/${org.id}/shifts/${s2Overlap}/assign`, owner.token, { employeeId: w1.employeeId });
    expect(res.status).toBe(409);
    expect(res.body.conflicts.map((c: { type: string }) => c.type)).toContain('OVERLAP');
  });

  it('blocks an assignment that leaves less than the minimum rest period', async () => {
    const res = await h.call('post', `/orgs/${org.id}/shifts/${s3Rest}/assign`, owner.token, { employeeId: w1.employeeId });
    expect(res.status).toBe(409);
    expect(res.body.conflicts.map((c: { type: string }) => c.type)).toContain('REST_PERIOD');
  });

  it('blocks assignment of an employee whose SIA licence expires before the shift ends', async () => {
    const guard = await activeEmployeeOf(h, org.id, owner, 'licence');
    await h.call('patch', `/orgs/${org.id}/employees/${guard.employeeId}`, owner.token, { siaExpiresOn: '2020-01-01' });
    const res = await h.call('post', `/orgs/${org.id}/shifts/${s4Late}/assign`, owner.token, { employeeId: guard.employeeId });
    expect(res.status).toBe(409);
    expect(res.body.conflicts.map((c: { type: string }) => c.type)).toContain('LICENCE_EXPIRED');
  });

  it('assigns the second worker to the late-starter shift', async () => {
    const res = await h.call('post', `/orgs/${org.id}/shifts/${s4Late}/assign`, owner.token, { employeeId: w2.employeeId });
    expect(res.status).toBe(201);
  });

  it('shows the roster on the shift list', async () => {
    const res = await h.call(
      'get',
      `/orgs/${org.id}/shifts?from=${encodeURIComponent(at(-120))}&to=${encodeURIComponent(at(12 * 60))}`,
      owner.token,
    );
    expect(res.status).toBe(200);
    const shift = res.body.find((s: { id: string }) => s.id === s1);
    expect(shift.assignments.map((a: { employeeId: string }) => a.employeeId)).toContain(w1.employeeId);
  });

  it('lets a worker clock in, take a break and clock out in one offline-synced batch', async () => {
    const batch = [
      { clientEventId: 'evt-in-0001', kind: 'CLOCK_IN', occurredAt: at(0), shiftId: s1, location: inside, offline: true },
      { clientEventId: 'evt-brk-01', kind: 'BREAK_START', occurredAt: at(1), location: inside },
      { clientEventId: 'evt-brk-02', kind: 'BREAK_END', occurredAt: at(2), location: inside },
      { clientEventId: 'evt-out-01', kind: 'CLOCK_OUT', occurredAt: at(10), location: inside },
    ];
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, w1.user.token, { events: batch });
    expect(res.status).toBe(200);
    expect(res.body.map((r: { status: string }) => r.status)).toEqual(['recorded', 'recorded', 'recorded', 'recorded']);
    expect(res.body[0].flags).toEqual([]);
  });

  it('treats a re-sent offline batch as idempotent', async () => {
    const batch = [{ clientEventId: 'evt-in-0001', kind: 'CLOCK_IN', occurredAt: at(0), shiftId: s1, location: inside }];
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, w1.user.token, { events: batch });
    expect(res.body).toEqual([{ clientEventId: 'evt-in-0001', status: 'duplicate' }]);
  });

  it('rejects events that break the clock state machine without storing them', async () => {
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, w1.user.token, {
      events: [{ clientEventId: 'evt-out-02', kind: 'CLOCK_OUT', occurredAt: at(11), shiftId: s1, location: inside }],
    });
    expect(res.body[0]).toEqual({ clientEventId: 'evt-out-02', status: 'rejected', reason: 'NOT_CLOCKED_IN' });
  });

  it('rejects clock-in against a shift the worker is not assigned to', async () => {
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, w1.user.token, {
      events: [{ clientEventId: 'evt-na-0001', kind: 'CLOCK_IN', occurredAt: at(12), shiftId: s4Late, location: inside }],
    });
    expect(res.body[0]).toMatchObject({ status: 'rejected', reason: 'NOT_ASSIGNED' });
  });

  it('flags a late arrival for review and queues a notification without accusing anyone', async () => {
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, w2.user.token, {
      events: [{ clientEventId: 'evt-late-01', kind: 'CLOCK_IN', occurredAt: at(0), shiftId: s4Late, location: inside }],
    });
    expect(res.body[0].status).toBe('recorded');
    expect(res.body[0].flags).toEqual(['LATE']);
    const mail = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findFirst({ where: { template: 'attendance.late', organisationId: org.id } }),
    );
    expect(mail).not.toBeNull();
  });

  it('flags clock-outs outside the site geofence for review rather than rejecting them', async () => {
    const elsewhere = { latitude: 51.62, longitude: -0.1278, accuracyMetres: 5 };
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, w2.user.token, {
      events: [{ clientEventId: 'evt-geo-001', kind: 'CLOCK_OUT', occurredAt: at(5), location: elsewhere }],
    });
    expect(res.body[0].status).toBe('recorded');
    expect(res.body[0].flags).toEqual(['OUTSIDE_GEOFENCE']);
  });

  it('rejects attendance events with timestamps far in the future', async () => {
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, w1.user.token, {
      events: [{ clientEventId: 'evt-future-1', kind: 'CLOCK_IN', occurredAt: new Date(Date.now() + 3600_000).toISOString(), shiftId: s1, location: inside }],
    });
    expect(res.body[0]).toMatchObject({ status: 'rejected', reason: 'FUTURE_TIMESTAMP' });
  });

  it('blocks clocking for suspended employees', async () => {
    const suspended = await activeEmployeeOf(h, org.id, owner, 'suspended');
    await h.call('patch', `/orgs/${org.id}/employees/${suspended.employeeId}`, owner.token, { status: 'SUSPENDED' });
    const res = await h.call('post', `/orgs/${org.id}/attendance/events`, suspended.user.token, {
      events: [{ clientEventId: 'evt-susp-01', kind: 'CLOCK_IN', occurredAt: at(0), shiftId: s1, location: inside }],
    });
    expect(res.status).toBe(403);
  });

  it('produces a timesheet with breaks deducted and anomalies surfaced', async () => {
    const from = new Date(base - 24 * 60 * MIN).toISOString();
    const to = new Date(base + 24 * 60 * MIN).toISOString();
    const res = await h.call('get', `/orgs/${org.id}/timesheets?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, owner.token);
    expect(res.status).toBe(200);
    const sheet = res.body.find((r: { employee: { id: string } }) => r.employee.id === w1.employeeId);
    expect(sheet.days[0].workedMinutes).toBe(9);
    expect(sheet.days[0].breakMinutes).toBe(1);
    expect(sheet.days[0].anomalies).toEqual([]);
  });

  it('lets a worker see their own assigned shifts only', async () => {
    const res = await h.call(
      'get',
      `/orgs/${org.id}/me/shifts?from=${encodeURIComponent(at(-120))}&to=${encodeURIComponent(at(24 * 60))}`,
      w1.user.token,
    );
    expect(res.status).toBe(200);
    const titles = res.body.map((a: { shift: { title: string } }) => a.shift.title);
    expect(titles).toContain('Day shift');
    expect(titles).not.toContain('Late starter');
  });

  it('lets a worker restore their own clock state without exposing other employees', async () => {
    const from = new Date(base - 24 * 60 * MIN).toISOString();
    const to = new Date(base + 24 * 60 * MIN).toISOString();
    const own = await h.call(
      'get',
      `/orgs/${org.id}/attendance/me?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      w1.user.token,
    );
    expect(own.status).toBe(200);
    expect(own.body.length).toBeGreaterThan(0);
    expect(own.body.every((event: { clientEventId: string }) => event.clientEventId.startsWith('evt-'))).toBe(true);

    const hidden = await h.call(
      'get',
      `/orgs/${org.id}/attendance/me?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      w2.user.token,
    );
    expect(hidden.status).toBe(200);
    expect(hidden.body.every((event: { clientEventId: string }) => event.clientEventId !== 'evt-in-0001')).toBe(true);
  });

  it('keeps attendance records readable only to attendance-permitted roles', async () => {
    expect((await h.call('get', `/orgs/${org.id}/attendance`, w1.user.token)).status).toBe(403);
    expect((await h.call('get', `/orgs/${org.id}/attendance`, owner.token)).status).toBe(200);
  });
});
