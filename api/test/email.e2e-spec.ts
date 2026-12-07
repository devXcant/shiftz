import { EmailService } from '../src/email/email.service';
import { EmailProvider, OutboundEmail, UnconfiguredEmailProvider } from '../src/email/providers';
import { createHarness, createOrg, registerUser, TestHarness, uniq } from './helpers';

class FakeProvider implements EmailProvider {
  sent: OutboundEmail[] = [];
  failuresRemaining = 0;

  async send(email: OutboundEmail): Promise<{ providerMessageId: string }> {
    if (this.failuresRemaining > 0) {
      this.failuresRemaining--;
      throw new Error('Resend responded 503: service unavailable');
    }
    this.sent.push(email);
    return { providerMessageId: `re_${this.sent.length}_${uniq()}` };
  }
}

const HOUR = 3600_000;

describe('transactional email outbox', () => {
  let h: TestHarness;
  let provider: FakeProvider;
  let emails: EmailService;

  /** Delivers everything due through the working fake provider, so earlier tests' messages cannot consume injected failures. */
  async function drain(): Promise<void> {
    provider.failuresRemaining = 0;
    for (let i = 0; i < 50; i++) {
      const s = await emails.dispatchDue({ limit: 500, now: new Date(Date.now() + 365 * 24 * HOUR) });
      if (s.sent + s.failed + s.deferred === 0) return;
    }
  }

  beforeAll(async () => {
    provider = new FakeProvider();
    h = await createHarness({ emailProvider: provider });
    emails = h.app.get(EmailService);
    await drain();
  });

  afterAll(() => h.close());

  it('records a message as SENT only after the provider returns an id', async () => {
    const owner = await registerUser(h, 'mailer');
    const org = await createOrg(h, owner, 'Mail Co');
    const before = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUniqueOrThrow({ where: { idempotencyKey: `organisation.registered:${org.id}` } }),
    );
    expect(before.status).toBe('QUEUED');
    expect(before.providerMessageId).toBeNull();

    const summary = await emails.dispatchDue({ limit: 500 });
    expect(summary.sent).toBeGreaterThanOrEqual(1);

    const after = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUniqueOrThrow({ where: { idempotencyKey: `organisation.registered:${org.id}` } }),
    );
    expect(after.status).toBe('SENT');
    expect(after.providerMessageId).toMatch(/^re_/);
    expect(after.sentAt).not.toBeNull();
    expect(provider.sent.find((m) => m.idempotencyKey === `organisation.registered:${org.id}`)?.subject).toContain('Mail Co');
  });

  it('never resends a message that has already been delivered', async () => {
    const before = provider.sent.length;
    await emails.dispatchDue({ limit: 500 });
    expect(provider.sent.some((m, i) => i >= before && m.idempotencyKey.startsWith('organisation.registered'))).toBe(false);
  });

  it('prevents duplicate emails for the same business event', async () => {
    const key = `test.duplicate:${uniq()}`;
    await h.prisma.withContext({ system: true }, async (tx) => {
      await emails.enqueue(tx, {
        organisationId: null,
        to: 'dup@example.test',
        template: 'account.welcome',
        data: { name: 'Dup' },
        idempotencyKey: key,
      });
      await emails.enqueue(tx, {
        organisationId: null,
        to: 'dup@example.test',
        template: 'account.welcome',
        data: { name: 'Dup again' },
        idempotencyKey: key,
      });
    });
    const rows = await h.prisma.withContext({ system: true }, (tx) => tx.emailMessage.findMany({ where: { idempotencyKey: key } }));
    expect(rows).toHaveLength(1);
  });

  it('retries transient provider failures with backoff and records the last error', async () => {
    await drain();
    const key = `test.retry:${uniq()}`;
    await h.prisma.withContext({ system: true }, (tx) =>
      emails.enqueue(tx, {
        organisationId: null,
        to: 'retry@example.test',
        template: 'account.welcome',
        data: { name: 'Retry' },
        idempotencyKey: key,
      }),
    );
    const now = new Date();
    provider.failuresRemaining = 2;

    const first = await emails.dispatchDue({ now, limit: 500 });
    expect(first.failed).toBeGreaterThanOrEqual(1);
    const afterFirst = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUniqueOrThrow({ where: { idempotencyKey: key } }),
    );
    expect(afterFirst.status).toBe('QUEUED');
    expect(afterFirst.attempts).toBe(1);
    expect(afterFirst.lastError).toContain('503');
    expect(afterFirst.nextAttemptAt.getTime()).toBeGreaterThan(now.getTime());

    await emails.dispatchDue({ now: new Date(now.getTime() + 2 * HOUR), limit: 500 });
    await emails.dispatchDue({ now: new Date(now.getTime() + 4 * HOUR), limit: 500 });
    const recovered = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUniqueOrThrow({ where: { idempotencyKey: key } }),
    );
    expect(recovered.status).toBe('SENT');
    expect(recovered.attempts).toBe(3);
    expect(recovered.lastError).toBeNull();
  });

  it('marks a message FAILED after exhausting retries so it is visible to administrators', async () => {
    await drain();
    const key = `test.exhaust:${uniq()}`;
    const now = Date.now();
    await h.prisma.withContext({ system: true }, (tx) =>
      emails.enqueue(tx, {
        organisationId: null,
        to: 'dead@example.test',
        template: 'account.welcome',
        data: { name: 'Dead' },
        idempotencyKey: key,
      }),
    );
    provider.failuresRemaining = 1000;
    for (let i = 0; i < 6; i++) {
      await emails.dispatchDue({ now: new Date(now + (i + 1) * 24 * HOUR), limit: 500 });
    }
    provider.failuresRemaining = 0;
    const row = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUniqueOrThrow({ where: { idempotencyKey: key } }),
    );
    expect(row.status).toBe('FAILED');
    expect(row.attempts).toBe(5);
    expect(row.sentAt).toBeNull();
  });

  it('keeps messages queued without claiming delivery when no provider is configured', async () => {
    await drain();
    const key = `test.unconfigured:${uniq()}`;
    await h.prisma.withContext({ system: true }, (tx) =>
      emails.enqueue(tx, {
        organisationId: null,
        to: 'pending@example.test',
        template: 'account.welcome',
        data: { name: 'Pending' },
        idempotencyKey: key,
      }),
    );
    const unconfigured = await createHarness({ emailProvider: new UnconfiguredEmailProvider() });
    try {
      const summary = await unconfigured.app.get(EmailService).dispatchDue({ limit: 500 });
      expect(summary.sent).toBe(0);
      expect(summary.deferred).toBeGreaterThanOrEqual(1);
      const row = await unconfigured.prisma.withContext({ system: true }, (tx) =>
        tx.emailMessage.findUniqueOrThrow({ where: { idempotencyKey: key } }),
      );
      expect(row.status).toBe('QUEUED');
      expect(row.attempts).toBe(0);
      expect(row.sentAt).toBeNull();
    } finally {
      await unconfigured.close();
    }
  });

  it('exposes delivery status to platform administrators only', async () => {
    const owner = await registerUser(h, 'notadmin');
    expect((await h.call('get', '/platform/email', owner.token)).status).toBe(403);
    await h.prisma.user.update({ where: { id: owner.id }, data: { platformAdmin: true } });
    const res = await h.call('get', '/platform/email?status=SENT', owner.token);
    expect(res.status).toBe(200);
    expect(res.body.every((m: { status: string }) => m.status === 'SENT')).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('"html"');
  });
});
