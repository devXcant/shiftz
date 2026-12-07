import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { createStripeClient, STRIPE } from './stripe.provider';

@Module({
  controllers: [BillingController],
  providers: [
    BillingService,
    { provide: STRIPE, useFactory: createStripeClient },
  ],
})
export class BillingModule {}
