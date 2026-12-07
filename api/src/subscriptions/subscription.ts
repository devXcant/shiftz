import { HttpException, HttpStatus } from '@nestjs/common';
import { OrgStatus } from '@prisma/client';

export interface SubscriptionState {
  status: OrgStatus;
  trialEndsAt: Date;
}

/** Writes are allowed while on an active or trial subscription, and during the PAST_DUE grace period. */
export function isWritable(org: SubscriptionState, now: Date): boolean {
  if (org.status === 'ACTIVE' || org.status === 'PAST_DUE') return true;
  return org.status === 'TRIAL' && org.trialEndsAt.getTime() > now.getTime();
}

/** Platform-level blocks: suspended or cancelled organisations are read-blocked too. */
export function isAccessible(org: SubscriptionState): boolean {
  return org.status !== 'SUSPENDED' && org.status !== 'CANCELLED';
}

export function assertCanWrite(org: SubscriptionState, now: Date = new Date()): void {
  if (!isAccessible(org)) {
    throw new HttpException('This organisation is suspended. Contact Ayorshiftz support.', HttpStatus.FORBIDDEN);
  }
  if (!isWritable(org, now)) {
    throw new HttpException(
      'Your subscription is not active. Your data is preserved; renew to make changes.',
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
