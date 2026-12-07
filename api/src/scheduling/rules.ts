export interface ShiftWindow {
  id: string;
  startsAt: Date;
  endsAt: Date;
  breakMinutes: number;
}

export interface SchedulingPolicy {
  /** Minimum hours between the end of one shift and the start of the next (UK Working Time Regulations: 11h daily rest). */
  minRestHours: number;
  /** Maximum paid hours in a week. Organisations can configure a lower limit. */
  maxWeeklyHours: number;
}

export const DEFAULT_POLICY: SchedulingPolicy = { minRestHours: 11, maxWeeklyHours: 48 };

export type ConflictType = 'OVERLAP' | 'REST_PERIOD' | 'WEEKLY_HOURS' | 'LICENCE_EXPIRED';

export interface Conflict {
  type: ConflictType;
  message: string;
  shiftId?: string;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function paidHours(shift: ShiftWindow): number {
  return (shift.endsAt.getTime() - shift.startsAt.getTime()) / HOUR_MS - shift.breakMinutes / 60;
}

/** Monday 00:00 UTC of the week containing `date`. */
export function weekStartUtc(date: Date): Date {
  const day = (date.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day));
}

export function findConflicts(
  candidate: ShiftWindow,
  existing: ShiftWindow[],
  options: { policy?: SchedulingPolicy; licenceExpiresOn?: Date | null } = {},
): Conflict[] {
  const policy = options.policy ?? DEFAULT_POLICY;
  const conflicts: Conflict[] = [];
  const cStart = candidate.startsAt.getTime();
  const cEnd = candidate.endsAt.getTime();

  for (const e of existing) {
    if (e.id === candidate.id) continue;
    const eStart = e.startsAt.getTime();
    const eEnd = e.endsAt.getTime();
    if (cStart < eEnd && eStart < cEnd) {
      conflicts.push({ type: 'OVERLAP', message: 'Overlaps another shift for this employee', shiftId: e.id });
      continue;
    }
    const gapHours = eEnd <= cStart ? (cStart - eEnd) / HOUR_MS : (eStart - cEnd) / HOUR_MS;
    if (gapHours < policy.minRestHours) {
      conflicts.push({
        type: 'REST_PERIOD',
        message: `Only ${gapHours.toFixed(1)}h rest between shifts; minimum is ${policy.minRestHours}h`,
        shiftId: e.id,
      });
    }
  }

  const weekStart = weekStartUtc(candidate.startsAt).getTime();
  const weekEnd = weekStart + 7 * DAY_MS;
  let weeklyHours = paidHours(candidate);
  for (const e of existing) {
    if (e.id === candidate.id) continue;
    const t = e.startsAt.getTime();
    if (t >= weekStart && t < weekEnd) weeklyHours += paidHours(e);
  }
  if (weeklyHours > policy.maxWeeklyHours) {
    conflicts.push({
      type: 'WEEKLY_HOURS',
      message: `Would total ${weeklyHours.toFixed(1)}h this week; maximum is ${policy.maxWeeklyHours}h`,
    });
  }

  if (options.licenceExpiresOn && options.licenceExpiresOn.getTime() < cEnd) {
    conflicts.push({ type: 'LICENCE_EXPIRED', message: 'SIA licence expires before this shift ends' });
  }

  return conflicts;
}
