import { createHarness, createOrg, PASSWORD, registerUser, TestHarness, TestUser, uniq } from './helpers';

describe('company invitations and onboarding', () => {
  let h: TestHarness;
  let owner: TestUser;
  let org: { id: string; name: string };

  beforeAll(async () => {
    h = await createHarness();
    owner = await registerUser(h, 'hr-owner');
    org = await createOrg(h, owner, 'Riverside Facilities');
  });

  afterAll(() => h.close());

  async function invite(extra: Record<string, unknown> = {}) {
    const res = await h.call('post', `/orgs/${org.id}/invitations`, owner.token, { roles: ['WORKER'], ...extra });
    expect(res.status).toBe(201);
    return res.body as { id: string; code: string; joinUrl: string };
  }

  function applicant(label: string) {
    return { fullName: `Applicant ${label}`, email: `${label}-${uniq()}@example.test`, password: PASSWORD };
  }

  it('publishes a join URL that points at the organisation invitation code', async () => {
    const inv = await invite();
    expect(inv.joinUrl).toContain(`/join/${inv.code}`);
    expect(inv.code).toMatch(/^[A-HJ-KM-NP-Z2-9]{10}$/);
  });

  it('describes a valid link publicly without exposing members', async () => {
    const inv = await invite();
    const res = await h.call('get', `/join/${inv.code}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ organisationName: org.name, roles: ['WORKER'], state: 'VALID', valid: true });
  });

  it('returns 404 for an unknown code', async () => {
    expect((await h.call('get', '/join/NOTAREALCODE')).status).toBe(404);
  });

  it('links the applicant to the correct organisation and places them in the approval queue', async () => {
    const inv = await invite();
    const person = applicant('queue');
    const res = await h.call('post', `/join/${inv.code}`, undefined, person);
    expect(res.status).toBe(201);
    expect(res.body.organisationId).toBe(org.id);
    expect(res.body.membershipStatus).toBe('PENDING_APPROVAL');

    const me = await h.call('get', '/auth/me', res.body.accessToken);
    expect(me.body.organisations.map((o: { organisationId: string }) => o.organisationId)).toEqual([org.id]);
    expect(me.body.organisations[0].membershipStatus).toBe('PENDING_APPROVAL');
  });

  it('enforces single-use invitations', async () => {
    const inv = await invite({ maxUses: 1 });
    expect((await h.call('post', `/join/${inv.code}`, undefined, applicant('once-a'))).status).toBe(201);
    const second = await h.call('post', `/join/${inv.code}`, undefined, applicant('once-b'));
    expect(second.status).toBe(410);
    expect((await h.call('get', `/join/${inv.code}`)).body.state).toBe('EXHAUSTED');
  });

  it('enforces multi-use limits', async () => {
    const inv = await invite({ maxUses: 2 });
    expect((await h.call('post', `/join/${inv.code}`, undefined, applicant('multi-a'))).status).toBe(201);
    expect((await h.call('post', `/join/${inv.code}`, undefined, applicant('multi-b'))).status).toBe(201);
    expect((await h.call('post', `/join/${inv.code}`, undefined, applicant('multi-c'))).status).toBe(410);
  });

  it('rejects expired invitations', async () => {
    const inv = await invite({ expiresInHours: 1 });
    await h.prisma.withContext({ orgId: org.id }, (tx) =>
      tx.invitation.update({ where: { id: inv.id }, data: { expiresAt: new Date(Date.now() - 60_000) } }),
    );
    const res = await h.call('post', `/join/${inv.code}`, undefined, applicant('expired'));
    expect(res.status).toBe(410);
    expect(res.body.message).toMatch(/expired/i);
    expect((await h.call('get', `/join/${inv.code}`)).body.valid).toBe(false);
  });

  it('rejects revoked invitations', async () => {
    const inv = await invite();
    const revoke = await h.call('post', `/orgs/${org.id}/invitations/${inv.id}/revoke`, owner.token);
    expect(revoke.status).toBe(201);
    const res = await h.call('post', `/join/${inv.code}`, undefined, applicant('revoked'));
    expect(res.status).toBe(410);
    expect(res.body.message).toMatch(/withdrawn/i);
  });

  it('queues confirmation to the applicant and a review notice to HR, and tracks them in the outbox', async () => {
    const inv = await invite();
    const person = applicant('notify');
    const res = await h.call('post', `/join/${inv.code}`, undefined, person);
    const pending = await h.call('get', `/orgs/${org.id}/memberships/pending`, owner.token);
    const membership = pending.body.find((m: { user: { email: string } }) => m.user.email === person.email);
    expect(membership).toBeDefined();

    const ownerRow = await h.prisma.user.findUniqueOrThrow({ where: { email: owner.email } });
    const applicantMail = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUnique({ where: { idempotencyKey: `application.received:${membership.id}` } }),
    );
    expect(applicantMail?.toAddress).toBe(person.email);
    expect(applicantMail?.organisationId).toBe(org.id);
    const hrMail = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUnique({ where: { idempotencyKey: `application.hr_notice:${membership.id}:${ownerRow.id}` } }),
    );
    expect(hrMail?.toAddress).toBe(owner.email);
    expect(res.body.membershipId).toBe(membership.id);
  });

  it('approves an applicant, activating membership and moving the employee to onboarding', async () => {
    const inv = await invite();
    const person = applicant('approve');
    const join = await h.call('post', `/join/${inv.code}`, undefined, person);
    const membershipId = join.body.membershipId;

    const approve = await h.call('post', `/orgs/${org.id}/memberships/${membershipId}/approve`, owner.token);
    expect(approve.status).toBe(200);
    expect(approve.body.status).toBe('ACTIVE');

    const me = await h.call('get', `/orgs/${org.id}/me/employee`, join.body.accessToken);
    expect(me.status).toBe(200);
    expect(me.body.status).toBe('PENDING_ONBOARDING');

    const again = await h.call('post', `/orgs/${org.id}/memberships/${membershipId}/approve`, owner.token);
    expect(again.status).toBe(400);
  });

  it('rejects an applicant so they lose organisation access', async () => {
    const inv = await invite();
    const join = await h.call('post', `/join/${inv.code}`, undefined, applicant('reject'));
    const reject = await h.call('post', `/orgs/${org.id}/memberships/${join.body.membershipId}/reject`, owner.token);
    expect(reject.status).toBe(200);
    const me = await h.call('get', `/orgs/${org.id}/me/employee`, join.body.accessToken);
    expect(me.status).toBe(403);
  });

  it('blocks duplicate membership for an existing member', async () => {
    const inv = await invite();
    const person = applicant('dupe');
    await h.call('post', `/join/${inv.code}`, undefined, person);
    const inv2 = await invite();
    const again = await h.call('post', `/join/${inv2.code}`, undefined, { ...person, password: PASSWORD });
    expect(again.status).toBe(409);
  });

  it('auto-activates applicants when the organisation chooses direct activation', async () => {
    await h.call('patch', `/orgs/${org.id}/settings`, owner.token, { onboardingPolicy: 'DIRECT_ACTIVATION' });
    const inv = await invite();
    const res = await h.call('post', `/join/${inv.code}`, undefined, applicant('direct'));
    expect(res.status).toBe(201);
    expect(res.body.membershipStatus).toBe('ACTIVE');
    await h.call('patch', `/orgs/${org.id}/settings`, owner.token, { onboardingPolicy: 'APPROVAL_REQUIRED' });
  });

  it('does not accept joins once the organisation subscription has lapsed', async () => {
    const lapsed = await createOrg(h, owner, 'Lapsed Ltd');
    const inv = await h.call('post', `/orgs/${lapsed.id}/invitations`, owner.token, { roles: ['WORKER'] });
    await h.prisma.withContext({ system: true }, (tx) =>
      tx.organisation.update({ where: { id: lapsed.id }, data: { trialEndsAt: new Date('2020-01-01T00:00:00Z') } }),
    );
    const res = await h.call('post', `/join/${inv.body.code}`, undefined, applicant('lapsed'));
    expect(res.status).toBe(402);
  });
});
