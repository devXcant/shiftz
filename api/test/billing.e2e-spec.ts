import Stripe from 'stripe';
import request from 'supertest';
import { createHarness, createOrg, registerUser, TestHarness, TestUser, uniq } from './helpers';

const WEBHOOK_SECRET = 'whsec_test_secret_for_tests';

function signed(_h: TestHarness, event: object) {
  const payload = JSON.stringify(event);
  const header = new Stripe('sk_test_dummy_for_local_tests').webhooks.generateTestHeaderString({
    payload,
    secret: WEBHOOK_SECRET,
  });
  return { payload, header };
}

async function sendWebhook(h: TestHarness, event: object, header?: string) {
  const { payload, header: signature } = signed(h, event);
  const res = await request(h.app.getHttpServer())
    .post('/v1/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', header ?? signature)
    .send(payload);
  return { status: res.status, body: res.body };
}

describe('Stripe billing', () => {
  let h: TestHarness;
  let owner: TestUser;
  let orgId: string;
  const created: { customers: unknown[]; sessions: any[] } = { customers: [], sessions: [] };

  // A real Stripe client (no network needed for signature checks) with the outbound calls replaced.
  const fakeStripe = new Stripe('sk_test_dummy_for_local_tests');
  (fakeStripe.customers as any).create = async (args: unknown) => {
    created.customers.push(args);
    return { id: `cus_${uniq()}` };
  };
  (fakeStripe.checkout.sessions as any).create = async (args: any) => {
    created.sessions.push(args);
    return { url: `https://checkout.stripe.test/${uniq()}` };
  };

  beforeAll(async () => {
    h = await createHarness({ stripe: fakeStripe });
    owner = await registerUser(h, 'billing-owner');
    orgId = (await createOrg(h, owner, 'Billing Test Ltd')).id;
  });

  afterAll(() => h.close());

  it('creates a Stripe customer and a subscription checkout for the chosen plan', async () => {
    const res = await h.call('post', `/orgs/${orgId}/billing/checkout`, owner.token, { plan: 'PROFESSIONAL' });
    expect(res.status).toBe(200);
    expect(res.body.url).toContain('checkout.stripe.test');
    const session = created.sessions[created.sessions.length - 1];
    expect(session.mode).toBe('subscription');
    expect(session.line_items).toEqual([{ price: 'price_test_professional', quantity: 1 }]);
    expect(session.metadata).toEqual({ organisationId: orgId, plan: 'PROFESSIONAL' });
    expect(session.client_reference_id).toBe(orgId);

    const stored = await h.prisma.withContext({ orgId }, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: orgId } }));
    expect(stored.stripeCustomerId).toBeTruthy();

    await h.call('post', `/orgs/${orgId}/billing/checkout`, owner.token, { plan: 'BUSINESS' });
    expect(created.customers).toHaveLength(1);
  });

  it('refuses to start checkout for the enterprise plan or for non-owners', async () => {
    expect((await h.call('post', `/orgs/${orgId}/billing/checkout`, owner.token, { plan: 'ENTERPRISE' })).status).toBe(400);
    const outsider = await registerUser(h, 'billing-outsider');
    expect((await h.call('post', `/orgs/${orgId}/billing/checkout`, outsider.token, { plan: 'STARTER' })).status).toBe(403);
  });

  it('rejects webhooks with an invalid signature', async () => {
    const event = { id: `evt_${uniq()}`, object: 'event', type: 'invoice.paid', data: { object: {} } };
    const res = await sendWebhook(h, event, 't=1,v1=deadbeef');
    expect(res.status).toBe(400);
  });

  it('activates the organisation on checkout completion and records it once', async () => {
    const subId = `sub_${uniq()}`;
    const event = {
      id: `evt_${uniq()}`,
      object: 'event',
      type: 'checkout.session.completed',
      data: {
        object: {
          customer: 'cus_test',
          subscription: subId,
          metadata: { organisationId: orgId, plan: 'BUSINESS' },
          client_reference_id: orgId,
        },
      },
    };
    const first = await sendWebhook(h, event);
    expect(first.body.outcome).toBe('processed');
    const second = await sendWebhook(h, event);
    expect(second.body.outcome).toBe('duplicate');

    const org = await h.prisma.withContext({ system: true }, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: orgId } }));
    expect(org.status).toBe('ACTIVE');
    expect(org.plan).toBe('BUSINESS');
    expect(org.stripeSubscriptionId).toBe(subId);

    const mail = await h.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findUnique({ where: { idempotencyKey: `billing.activated:${event.id}` } }),
    );
    expect(mail?.template).toBe('billing.activated');
  });

  it('moves the organisation to past-due on a failed payment, then back to active when paid', async () => {
    const org = await h.prisma.withContext({ system: true }, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: orgId } }));
    const failed = { id: `evt_${uniq()}`, object: 'event', type: 'invoice.payment_failed', data: { object: { subscription: org.stripeSubscriptionId } } };
    expect((await sendWebhook(h, failed)).body.outcome).toBe('processed');
    let current = await h.prisma.withContext({ system: true }, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: orgId } }));
    expect(current.status).toBe('PAST_DUE');

    const paid = { id: `evt_${uniq()}`, object: 'event', type: 'invoice.paid', data: { object: { subscription: org.stripeSubscriptionId } } };
    await sendWebhook(h, paid);
    current = await h.prisma.withContext({ system: true }, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: orgId } }));
    expect(current.status).toBe('ACTIVE');
  });

  it('cancels the organisation when the subscription is deleted, without deleting its data', async () => {
    const org = await h.prisma.withContext({ system: true }, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: orgId } }));
    const deleted = {
      id: `evt_${uniq()}`,
      object: 'event',
      type: 'customer.subscription.deleted',
      data: { object: { id: org.stripeSubscriptionId, status: 'canceled', metadata: {} } },
    };
    expect((await sendWebhook(h, deleted)).body.outcome).toBe('processed');
    const current = await h.prisma.withContext({ system: true }, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: orgId } }));
    expect(current.status).toBe('CANCELLED');
    const read = await h.call('get', `/orgs/${orgId}/employees`, owner.token);
    expect(read.status).toBe(403);
    expect(await h.prisma.withContext({ system: true }, (tx) => tx.organisation.count({ where: { id: orgId } }))).toBe(1);
  });

  it('ignores events for organisations it does not know', async () => {
    const event = { id: `evt_${uniq()}`, object: 'event', type: 'invoice.paid', data: { object: { subscription: 'sub_unknown' } } };
    expect((await sendWebhook(h, event)).body.outcome).toBe('ignored');
  });
});
