import Stripe from 'stripe';

export const STRIPE = Symbol('STRIPE');

/** Null when STRIPE_SECRET_KEY is not configured. Billing routes then return 503 instead of pretending to work. */
export function createStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  return key ? new Stripe(key) : null;
}
