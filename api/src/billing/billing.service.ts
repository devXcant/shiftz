import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { OrgStatus, Plan, Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { AuditService } from '../common/audit';
import { TenantContext } from '../common/decorators';
import { EmailService } from '../email/email.service';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { STRIPE } from './stripe.provider';

export const PAID_PLANS = ['STARTER', 'PROFESSIONAL', 'BUSINESS'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

export function priceIdFor(plan: PaidPlan): string {
  const id = process.env[`STRIPE_PRICE_${plan}`];
  if (!id) throw new ServiceUnavailableException(`The ${plan} plan is not configured for billing yet`);
  return id;
}

/** Maps a Stripe subscription status to an Ayorshiftz organisation status. null means "leave unchanged". */
export function orgStatusFor(stripeStatus: string, deleted: boolean): OrgStatus | null {
  if (deleted) return 'CANCELLED';
  switch (stripeStatus) {
    case 'active':
    case 'trialing':
      return 'ACTIVE';
    case 'past_due':
      return 'PAST_DUE';
    case 'unpaid':
      return 'SUSPENDED';
    case 'canceled':
    case 'incomplete_expired':
      return 'CANCELLED';
    default:
      return null;
  }
}

/** Stripe moved invoice->subscription into parent details in newer API versions; read either shape. */
export function subscriptionIdOfInvoice(invoice: Stripe.Invoice): string | null {
  const legacy = (invoice as unknown as { subscription?: string | null }).subscription;
  if (legacy) return legacy;
  const parent = (invoice as unknown as {
    parent?: { subscription_details?: { subscription?: string | null } | null } | null;
  }).parent;
  return parent?.subscription_details?.subscription ?? null;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    @Inject(STRIPE) private readonly stripe: Stripe | null,
  ) {}

  private client(): Stripe {
    if (!this.stripe) throw new ServiceUnavailableException('Billing is not configured on this server');
    return this.stripe;
  }

  async startCheckout(tenant: TenantContext, plan: PaidPlan) {
    const stripe = this.client();
    const priceId = priceIdFor(plan);
    const ctx = { orgId: tenant.organisationId, userId: tenant.userId };
    const org = await this.prisma.withContext(ctx, (tx) => tx.organisation.findUniqueOrThrow({ where: { id: tenant.organisationId } }));

    let customerId = org.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        name: org.name,
        email: org.email,
        metadata: { organisationId: org.id },
      });
      customerId = customer.id;
      await this.prisma.withContext(ctx, (tx) =>
        tx.organisation.update({ where: { id: org.id }, data: { stripeCustomerId: customerId } }),
      );
    }

    const base = process.env.APP_BASE_URL ?? 'http://localhost:3000';
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      client_reference_id: org.id,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${base}/billing?org=${org.id}&checkout=success`,
      cancel_url: `${base}/billing?org=${org.id}&checkout=cancelled`,
      metadata: { organisationId: org.id, plan },
      subscription_data: { metadata: { organisationId: org.id, plan } },
    });
    return { url: session.url };
  }

  /**
   * Applies one verified Stripe event. Runs in a single transaction together with the
   * idempotency record, so a failure rolls both back and Stripe's retry is processed normally.
   */
  async applyEvent(event: Stripe.Event): Promise<'processed' | 'duplicate' | 'ignored'> {
    return this.prisma.withContext({ system: true }, async (tx) => {
      try {
        await tx.stripeEvent.create({ data: { id: event.id, type: event.type } });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return 'duplicate';
        throw err;
      }

      switch (event.type) {
        case 'checkout.session.completed': {
          const session = event.data.object as Stripe.Checkout.Session;
          const orgId = session.metadata?.organisationId ?? session.client_reference_id;
          const plan = session.metadata?.plan as Plan | undefined;
          if (!orgId) return 'ignored';
          const org = await tx.organisation.findUnique({ where: { id: orgId } });
          if (!org) return 'ignored';
          await tx.organisation.update({
            where: { id: orgId },
            data: {
              status: 'ACTIVE',
              plan: plan && PAID_PLANS.includes(plan as PaidPlan) ? plan : org.plan,
              stripeCustomerId: typeof session.customer === 'string' ? session.customer : org.stripeCustomerId,
              stripeSubscriptionId: typeof session.subscription === 'string' ? session.subscription : org.stripeSubscriptionId,
            },
          });
          await this.recordAndNotify(tx, orgId, 'billing.activated', event.id, { plan: plan ?? org.plan });
          return 'processed';
        }

        case 'customer.subscription.created':
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted': {
          const sub = event.data.object as Stripe.Subscription;
          const org = await this.findOrg(tx, sub.id, sub.metadata?.organisationId);
          if (!org) return 'ignored';
          const status = orgStatusFor(sub.status, event.type === 'customer.subscription.deleted');
          const plan = sub.metadata?.plan as Plan | undefined;
          if (!status && !plan) return 'ignored';
          await tx.organisation.update({
            where: { id: org.id },
            data: {
              ...(status ? { status } : {}),
              ...(plan && PAID_PLANS.includes(plan as PaidPlan) ? { plan } : {}),
              stripeSubscriptionId: sub.id,
            },
          });
          if (status === 'CANCELLED') await this.recordAndNotify(tx, org.id, 'billing.cancelled', event.id, {});
          return 'processed';
        }

        case 'invoice.paid': {
          const invoice = event.data.object as Stripe.Invoice;
          const subId = subscriptionIdOfInvoice(invoice);
          const org = subId ? await this.findOrg(tx, subId) : null;
          if (!org || org.status === 'SUSPENDED' || org.status === 'CANCELLED') return 'ignored';
          await tx.organisation.update({ where: { id: org.id }, data: { status: 'ACTIVE' } });
          return 'processed';
        }

        case 'invoice.payment_failed': {
          const invoice = event.data.object as Stripe.Invoice;
          const subId = subscriptionIdOfInvoice(invoice);
          const org = subId ? await this.findOrg(tx, subId) : null;
          if (!org) return 'ignored';
          await tx.organisation.update({ where: { id: org.id }, data: { status: 'PAST_DUE' } });
          await this.recordAndNotify(tx, org.id, 'billing.payment_failed', event.id, {});
          return 'processed';
        }

        default:
          return 'ignored';
      }
    });
  }

  private async findOrg(tx: Tx, stripeSubscriptionId: string, organisationId?: string) {
    if (organisationId) {
      const byMeta = await tx.organisation.findUnique({ where: { id: organisationId } });
      if (byMeta) return byMeta;
    }
    return tx.organisation.findFirst({ where: { stripeSubscriptionId } });
  }

  private async recordAndNotify(
    tx: Tx,
    organisationId: string,
    template: 'billing.activated' | 'billing.payment_failed' | 'billing.cancelled',
    eventId: string,
    extra: Record<string, string>,
  ) {
    const org = await tx.organisation.findUniqueOrThrow({ where: { id: organisationId }, select: { name: true, email: true, plan: true } });
    await this.email.enqueue(tx, {
      organisationId,
      to: org.email,
      template,
      data: { orgName: org.name, plan: extra.plan ?? org.plan },
      idempotencyKey: `${template}:${eventId}`,
    });
    await this.audit.record(tx, {
      organisationId,
      actorUserId: null,
      action: `billing.${template.split('.')[1]}`,
      entityType: 'organisation',
      entityId: organisationId,
      metadata: { stripeEventId: eventId },
    });
  }
}
