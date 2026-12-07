import { createHarness, createOrg, registerUser, activeEmployeeOf, TestHarness, TestUser } from './helpers';

describe('multi-tenant isolation', () => {
  let h: TestHarness;
  let ownerA: TestUser;
  let ownerB: TestUser;
  let orgA: { id: string; name: string };
  let orgB: { id: string; name: string };
  let empA: { employeeId: string; user: TestUser };
  let siteB: string;
  let shiftB: string;

  beforeAll(async () => {
    h = await createHarness();
    ownerA = await registerUser(h, 'ownerA');
    ownerB = await registerUser(h, 'ownerB');
    orgA = await createOrg(h, ownerA, 'ABC Security');
    orgB = await createOrg(h, ownerB, 'SecureGuard');
    empA = await activeEmployeeOf(h, orgA.id, ownerA, 'alpha');

    const site = await h.call('post', `/orgs/${orgB.id}/sites`, ownerB.token, { name: 'B HQ' });
    siteB = site.body.id;
    const shift = await h.call('post', `/orgs/${orgB.id}/shifts`, ownerB.token, {
      siteId: siteB,
      title: 'B night',
      startsAt: '2027-01-11T20:00:00Z',
      endsAt: '2027-01-12T06:00:00Z',
    });
    shiftB = shift.body.id;
  });

  afterAll(() => h.close());

  it('runs database queries as the non-owner application role, so RLS applies', async () => {
    const rows = await h.prisma.$queryRaw<{ current_user: string }[]>`SELECT current_user`;
    expect(rows[0].current_user).toBe('ayorshiftz_app');
  });

  it('returns no tenant rows when no tenant context is set (default deny)', async () => {
    const count = await h.prisma.withContext({}, (tx) => tx.employee.count());
    expect(count).toBe(0);
  });

  it('hides another tenant\'s employee from direct database queries', async () => {
    const row = await h.prisma.withContext({ orgId: orgB.id, userId: ownerB.id }, (tx) =>
      tx.employee.findUnique({ where: { id: empA.employeeId } }),
    );
    expect(row).toBeNull();
    const visible = await h.prisma.withContext({ orgId: orgA.id, userId: ownerA.id }, (tx) =>
      tx.employee.findUnique({ where: { id: empA.employeeId } }),
    );
    expect(visible?.id).toBe(empA.employeeId);
  });

  it('blocks a user from another organisation\'s employee list', async () => {
    const res = await h.call('get', `/orgs/${orgA.id}/employees`, ownerB.token);
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain(empA.employeeId);
  });

  it('returns 404 for another tenant\'s employee id through the wrong organisation', async () => {
    const res = await h.call('get', `/orgs/${orgB.id}/employees/${empA.employeeId}`, ownerB.token);
    expect(res.status).toBe(404);
  });

  it('lets an owner see their own employees', async () => {
    const res = await h.call('get', `/orgs/${orgA.id}/employees`, ownerA.token);
    expect(res.status).toBe(200);
    expect(res.body.map((e: { id: string }) => e.id)).toContain(empA.employeeId);
    expect(res.body.every((e: { organisationId: string }) => e.organisationId === orgA.id)).toBe(true);
  });

  it('prevents a site or shift in another tenant from being used through a foreign organisation', async () => {
    const siteRes = await h.call('post', `/orgs/${orgA.id}/sites/${siteB}/employees`, ownerA.token, {
      employeeId: empA.employeeId,
    });
    expect(siteRes.status).toBe(404);

    const assignRes = await h.call('post', `/orgs/${orgA.id}/shifts/${shiftB}/assign`, ownerA.token, {
      employeeId: empA.employeeId,
    });
    expect(assignRes.status).toBe(404);

    const shiftsA = await h.call('get', `/orgs/${orgA.id}/shifts?from=2027-01-01T00:00:00Z&to=2027-02-01T00:00:00Z`, ownerA.token);
    expect(shiftsA.body.map((s: { id: string }) => s.id)).not.toContain(shiftB);
  });

  it('rejects a shift that references a site from another organisation', async () => {
    const res = await h.call('post', `/orgs/${orgA.id}/shifts`, ownerA.token, {
      siteId: siteB,
      title: 'Injected',
      startsAt: '2027-01-11T08:00:00Z',
      endsAt: '2027-01-11T16:00:00Z',
    });
    expect(res.status).toBe(400);
  });

  it('does not let a non-member read an organisation record', async () => {
    const res = await h.call('get', `/orgs/${orgA.id}`, ownerB.token);
    expect(res.status).toBe(403);
  });

  it('exposes only the caller\'s own memberships when listing organisations', async () => {
    const res = await h.call('get', '/auth/me', ownerB.token);
    const ids = res.body.organisations.map((o: { organisationId: string }) => o.organisationId);
    expect(ids).toEqual([orgB.id]);
  });

  it('keeps audit logs tenant scoped', async () => {
    const forbidden = await h.call('get', `/orgs/${orgA.id}/audit`, ownerB.token);
    expect(forbidden.status).toBe(403);
    const res = await h.call('get', `/orgs/${orgA.id}/audit`, ownerA.token);
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body.every((row: { organisationId: string }) => row.organisationId === orgA.id)).toBe(true);
  });

  it('rejects malformed organisation identifiers without touching the database', async () => {
    const res = await h.call('get', '/orgs/not-a-uuid/employees', ownerA.token);
    expect(res.status).toBe(404);
  });

  it('requires authentication for tenant routes', async () => {
    const res = await h.call('get', `/orgs/${orgA.id}/employees`);
    expect(res.status).toBe(401);
  });
});
