import { BadRequestException, Body, Controller, HttpCode, Inject, Post, Req, ServiceUnavailableException } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { Request } from 'express';
import { z } from 'zod';
import { AllowInactiveSubscription, Public, RequirePermissions, Tenant, TenantContext } from '../common/decorators';
import { Permission } from '../common/permissions';
import { parse } from '../common/validation';
import { BillingService, PAID_PLANS } from './billing.service';
import { STRIPE } from './stripe.provider';
import Stripe from 'stripe';

const checkoutSchema = z.object({ plan: z.enum(PAID_PLANS) });

@Controller()
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    @Inject(STRIPE) private readonly stripe: Stripe | null,
  ) {}

  @RequirePermissions(Permission.BILLING_MANAGE)
  @AllowInactiveSubscription()
  @Post('orgs/:orgId/billing/checkout')
  @HttpCode(200)
  checkout(@Tenant() tenant: TenantContext, @Body() body: unknown) {
    return this.billing.startCheckout(tenant, parse(checkoutSchema, body).plan);
  }

  /** Stripe calls this endpoint. The signature check uses the raw request body. */
  @Public()
  @Post('webhooks/stripe')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!this.stripe || !secret) throw new ServiceUnavailableException('Stripe webhooks are not configured');
    const signature = req.headers['stripe-signature'];
    if (typeof signature !== 'string' || !req.rawBody) throw new BadRequestException('Missing Stripe signature');
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(req.rawBody, signature, secret);
    } catch {
      throw new BadRequestException('Invalid Stripe signature');
    }
    const outcome = await this.billing.applyEvent(event);
    return { received: true, outcome };
  }
}
