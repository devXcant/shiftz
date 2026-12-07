import { PaymentRequiredException } from '../common/errors';
import { Tx } from '../prisma/prisma.service';
import { LICENSED_EMPLOYEE_STATUSES, PLANS } from './plans';

/** Enforced by the backend whenever a licensed employee slot is taken. */
export async function assertLicenceCapacity(tx: Tx, organisationId: string): Promise<void> {
  const org = await tx.organisation.findUniqueOrThrow({
    where: { id: organisationId },
    select: { plan: true },
  });
  const limit = PLANS[org.plan].employeeLimit;
  if (limit === null) return;
  const used = await tx.employee.count({
    where: { organisationId, status: { in: [...LICENSED_EMPLOYEE_STATUSES] } },
  });
  if (used >= limit) {
    throw new PaymentRequiredException(
      `Your ${PLANS[org.plan].name} plan includes ${limit} licensed employees and that limit has been reached. Upgrade to add more.`,
    );
  }
}
