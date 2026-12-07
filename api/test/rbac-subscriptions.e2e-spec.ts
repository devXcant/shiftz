import { activeEmployeeOf, createHarness, createOrg, joinViaInvitation, PASSWORD, registerUser, TestHarness, TestUser, uniq } from './helpers';

describe('roles, permissions and subscription enforcement', () => {
  let h: TestHarness;
  let owner: TestUser;
  let org: { id: string; name: string };
  let worker: TestUser;
  let supervisor: TestUser;
  let admin: TestUser;

  beforeAll(async () => {
    h = await createHarness();
    owner = await registerUser(h, 'owner');
    org = await createOrg(h, owner, 'Premier Events');
    worker = (await activeEmployeeOf(h, org.id, owner, 'worker')).user;
    supervisor = (await activeEmployeeOf(h, org.id, owner, 'sup', ['WORKER', 'SUPERVISOR'])).user;
    const adminJoin = await joinViaInvitation(h, org.id, owner, ['ADMIN'], 'admin');
    admin = adminJoin.user;
  });

  afterAll(() => h.close());

  it('gives a worker no management functions', async () => {
    expect((await h.call('get', `/orgs/${org.id}/employees`, worker.token)).status).toBe(403);
    expect((await h.call('get', `/orgs/${org.id}/audit`, worker.token)).status).toBe(403);
    expect((await h.call('get', `/orgs/${org.id}/subscription`, worker.token)).status).toBe(403);
    expect((await h.call('post', `/orgs/${org.id}/shifts`, worker.token, {})).status).toBe(403);
    expect((await h.call('post', `/orgs/${org.id}/invitations`, worker.token, { roles: ['WORKER'] })).status).toBe(403);
  });

  it('lets a worker see their own shifts', async () => {
    const res = await h.call('get', `/orgs/${org.id}/me/shifts`, worker.token);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('lets a supervisor who is also a worker read the team but not manage shifts', async () => {
    expect((await h.call('get', `/orgs/${org.id}/employees`, supervisor.token)).status).toBe(200);
    expect((await h.call('post', `/orgs/${org.id}/shifts`, supervisor.token, {})).status).toBe(403);
    expect((await h.call('get', `/orgs/${org.id}/me/employee`, supervisor.token)).status).toBe(200);
  });

  it('stops an administrator from granting owner access', async () => {
    const res = await h.call('post', `/orgs/${org.id}/invitations`, admin.token, { roles: ['OWNER'] });
    expect(res.status).toBe(403);
    const ok = await h.call('post', `/orgs/${org.id}/invitations`, admin.token, { roles: ['HR'] });
    expect(ok.status).toBe(201);
  });

  it('prevents organisation administrators from using platform administration', async () => {
    expect((await h.call('get', '/platform/organisations', owner.token)).status).toBe(403);
    expect((await h.call('post', '/platform/email/dispatch', admin.token)).status).toBe(403);
  });

  it('lets a platform administrator manage organisation status, and suspension blocks the tenant', async () => {
    const platformAdmin = await registerUser(h, 'platform');
    await h.prisma.user.update({ where: { id: platformAdmin.id }, data: { platformAdmin: true } });

    const list = await h.call('get', '/platform/organisations', platformAdmin.token);
    expect(list.status).toBe(200);
    expect(list.body.map((o: { id: string }) => o.id)).toContain(org.id);
    expect(JSON.stringify(list.body)).not.toMatch(/passwordHash/);

    const suspend = await h.call('patch', `/platform/organisations/${org.id}`, platformAdmin.token, { status: 'SUSPENDED' });
    expect(suspend.status).toBe(200);
    expect((await h.call('get', `/orgs/${org.id}/employees`, owner.token)).status).toBe(403);

    await h.call('patch', `/platform/organisations/${org.id}`, platformAdmin.token, { status: 'ACTIVE' });
    expect((await h.call('get', `/orgs/${org.id}/employees`, owner.token)).status).toBe(200);
  });

  it('blocks writes once the trial has expired but keeps data readable', async () => {
    await h.prisma.withContext({ system: true }, (tx) =>
      tx.organisation.update({ where: { id: org.id }, data: { status: 'TRIAL', trialEndsAt: new Date('2020-01-01T00:00:00Z') } }),
    );
    const write = await h.call('post', `/orgs/${org.id}/sites`, owner.token, { name: 'Blocked site' });
    expect(write.status).toBe(402);
    const read = await h.call('get', `/orgs/${org.id}/sites`, owner.token);
    expect(read.status).toBe(200);

    const sub = await h.call('get', `/orgs/${org.id}/subscription`, owner.token);
    expect(sub.status).toBe(200);
    expect(sub.body.writable).toBe(false);

    await h.prisma.withContext({ system: true }, (tx) =>
      tx.organisation.update({ where: { id: org.id }, data: { status: 'ACTIVE' } }),
    );
    expect((await h.call('post', `/orgs/${org.id}/sites`, owner.token, { name: 'Now allowed' })).status).toBe(201);
  });

  it('enforces the Starter plan employee licence limit on the backend', async () => {
    const fresh = await createOrg(h, owner, 'Limit Test');
    for (let i = 0; i < 25; i++) {
      const res = await h.call('post', `/orgs/${fresh.id}/employees`, owner.token, {
        firstName: 'Staff',
        lastName: `Member ${i}`,
        email: `staff-${uniq()}@example.test`,
        status: 'ACTIVE',
      });
      expect(res.status).toBe(201);
    }
    const over = await h.call('post', `/orgs/${fresh.id}/employees`, owner.token, {
      firstName: 'One',
      lastName: 'Too Many',
      email: `over-${uniq()}@example.test`,
      status: 'ACTIVE',
    });
    expect(over.status).toBe(402);

    const applicantStatus = await h.call('post', `/orgs/${fresh.id}/employees`, owner.token, {
      firstName: 'Applicant',
      lastName: 'Pending',
      email: `applicant-${uniq()}@example.test`,
      status: 'APPLICANT',
    });
    expect(applicantStatus.status).toBe(201);

    const sub = await h.call('get', `/orgs/${fresh.id}/subscription`, owner.token);
    expect(sub.body.usage).toMatchObject({ licensedEmployees: 25, employeeLimit: 25 });
  });

  it('lets one person belong to two organisations with separate employee records', async () => {
    const person = await registerUser(h, 'multi');
    const orgX = await createOrg(h, owner, 'Multi X');
    const orgY = await createOrg(h, owner, 'Multi Y');

    await h.call('patch', `/orgs/${orgY.id}/settings`, owner.token, { onboardingPolicy: 'DIRECT_ACTIVATION' });
    const orgXInv = await h.call('post', `/orgs/${orgX.id}/invitations`, owner.token, { roles: ['WORKER'] });
    const orgYInv = await h.call('post', `/orgs/${orgY.id}/invitations`, owner.token, { roles: ['WORKER'] });

    const joinX = await h.call('post', `/join/${orgXInv.body.code}`, undefined, {
      fullName: 'Pat Multi',
      email: person.email,
      password: PASSWORD,
    });
    expect(joinX.status).toBe(201);
    const joinY = await h.call('post', `/join/${orgYInv.body.code}`, undefined, {
      fullName: 'Pat Multi',
      email: person.email,
      password: PASSWORD,
    });
    expect(joinY.status).toBe(201);
    expect(joinY.body.membershipStatus).toBe('ACTIVE');

    const me = await h.call('get', '/auth/me', person.token);
    const ids = me.body.organisations.map((o: { organisationId: string }) => o.organisationId).sort();
    expect(ids).toEqual([orgX.id, orgY.id].sort());

    const pendingX = await h.call('get', `/orgs/${orgX.id}/me/employee`, person.token);
    expect(pendingX.status).toBe(403);

    const empY = await h.call('get', `/orgs/${orgY.id}/me/employee`, person.token);
    expect(empY.status).toBe(200);
    expect(empY.body.organisationId).toBe(orgY.id);
  });

  it('requires the existing account password to join with an existing email', async () => {
    const person = await registerUser(h, 'existing');
    const inv = await h.call('post', `/orgs/${org.id}/invitations`, owner.token, { roles: ['WORKER'] });
    const noPassword = await h.call('post', `/join/${inv.body.code}`, undefined, {
      fullName: 'Existing Person',
      email: person.email,
    });
    expect(noPassword.status).toBe(409);
    const wrong = await h.call('post', `/join/${inv.body.code}`, undefined, {
      fullName: 'Existing Person',
      email: person.email,
      password: 'the-wrong-password',
    });
    expect(wrong.status).toBe(401);
  });
});
