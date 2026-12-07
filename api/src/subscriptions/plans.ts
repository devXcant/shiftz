import { Plan } from '@prisma/client';

/**
 * Initial plan catalogue from the product specification. Prices are in pence (GBP).
 * Employee and storage limits are proposed defaults and should be confirmed before launch.
 */
export interface PlanDefinition {
  name: string;
  monthlyPricePence: number | null;
  employeeLimit: number | null;
  storageLimitGb: number | null;
}

export const PLANS: Record<Plan, PlanDefinition> = {
  STARTER: { name: 'Starter', monthlyPricePence: 4900, employeeLimit: 25, storageLimitGb: 5 },
  PROFESSIONAL: { name: 'Professional', monthlyPricePence: 14900, employeeLimit: 150, storageLimitGb: 50 },
  BUSINESS: { name: 'Business', monthlyPricePence: 29900, employeeLimit: 1000, storageLimitGb: 250 },
  ENTERPRISE: { name: 'Enterprise', monthlyPricePence: null, employeeLimit: null, storageLimitGb: null },
};

export const TRIAL_DAYS = 14;

/** Employees in these statuses consume a licence slot. Applicants do not. */
export const LICENSED_EMPLOYEE_STATUSES = ['ACTIVE', 'PENDING_ONBOARDING', 'ON_LEAVE', 'SUSPENDED'] as const;
