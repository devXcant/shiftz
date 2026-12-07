import { createHarness, createOrg, registerUser, TestHarness, TestUser, PASSWORD, uniq } from './helpers';
import { isSentryEnabled } from '../src/observability/sentry';

describe('rate limiting and error handling', () => {
  let h: TestHarness;
  let owner: TestUser;

  beforeAll(async () => {
    h = await createHarness();
    owner = await registerUser(h, 'sec-owner');
  });

  afterAll(() => h.close());

  it('throttles repeated login attempts and returns 429 with a clear message', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await h.call('post', '/auth/login', undefined, { email: owner.email, password: 'wrong-password-1' });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([...Array(10).fill(401), 429]);
    expect(statuses[10]).toBe(429);
    const blocked = await h.call('post', '/auth/login', undefined, { email: owner.email, password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/too many attempts/i);
  });

  it('returns validation errors without internal details', async () => {
    const org = await createOrg(h, owner, 'Leak Check');
    const res = await h.call('post', `/orgs/${org.id}/shifts/not-a-uuid/assign`, owner.token, { employeeId: 'nope' });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/prisma|stack|at /i);
  });

  it('keeps error reporting disabled when no Sentry DSN is configured', () => {
    expect(isSentryEnabled()).toBe(false);
  });

  it('rejects oversized or malformed input before it reaches the database', async () => {
    const res = await h.call('post', '/auth/register', undefined, { email: `x${uniq()}@example.test`, password: 'short', fullName: 'A' });
    expect(res.status).toBe(400);
    expect(res.body.issues.length).toBeGreaterThan(0);
  });
});
