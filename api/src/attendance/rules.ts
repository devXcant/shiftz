export type AttendanceKind = 'CLOCK_IN' | 'CLOCK_OUT' | 'BREAK_START' | 'BREAK_END';

export interface Location {
  latitude: number;
  longitude: number;
  accuracyMetres?: number | null;
}

export interface SiteFence {
  latitude: number | null;
  longitude: number | null;
  geofenceMetres: number;
}

export const LATE_GRACE_MINUTES = 5;
export const MAX_ACCEPTABLE_ACCURACY_METRES = 100;

/** Great-circle distance in metres (haversine). */
export function distanceMetres(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Review flags only. Flags never decide misconduct: they prompt a supervisor to check the record.
 */
export function evaluateFlags(input: {
  kind: AttendanceKind;
  occurredAt: Date;
  location?: Location | null;
  site?: SiteFence | null;
  shiftStartsAt?: Date | null;
}): string[] {
  const flags: string[] = [];

  if (input.kind === 'CLOCK_IN' && input.shiftStartsAt) {
    const graceEnd = input.shiftStartsAt.getTime() + LATE_GRACE_MINUTES * 60_000;
    if (input.occurredAt.getTime() > graceEnd) flags.push('LATE');
  }

  const fence = input.site;
  if (fence && fence.latitude !== null && fence.longitude !== null) {
    if (!input.location) {
      flags.push('MISSING_LOCATION');
    } else {
      if ((input.location.accuracyMetres ?? 0) > MAX_ACCEPTABLE_ACCURACY_METRES) flags.push('LOW_ACCURACY');
      const distance = distanceMetres(input.location, { latitude: fence.latitude, longitude: fence.longitude });
      const tolerance = Math.min(input.location.accuracyMetres ?? 0, MAX_ACCEPTABLE_ACCURACY_METRES);
      if (distance - tolerance > fence.geofenceMetres) flags.push('OUTSIDE_GEOFENCE');
    }
  }
  return flags;
}

/** Legal state transitions for a single employee's attendance stream. */
export function nextStateError(last: AttendanceKind | null, next: AttendanceKind): string | null {
  switch (next) {
    case 'CLOCK_IN':
      return last === null || last === 'CLOCK_OUT' ? null : 'ALREADY_CLOCKED_IN';
    case 'CLOCK_OUT':
      return last === 'CLOCK_IN' || last === 'BREAK_END' || last === 'BREAK_START' ? null : 'NOT_CLOCKED_IN';
    case 'BREAK_START':
      return last === 'CLOCK_IN' || last === 'BREAK_END' ? null : 'NOT_CLOCKED_IN';
    case 'BREAK_END':
      return last === 'BREAK_START' ? null : 'NOT_ON_BREAK';
  }
}

export interface TimedEvent {
  kind: AttendanceKind;
  occurredAt: Date;
}

export interface TimesheetDay {
  date: string;
  workedMinutes: number;
  breakMinutes: number;
  overtimeMinutes: number;
  anomalies: string[];
}

export function buildTimesheet(events: TimedEvent[], dailyOvertimeMinutes = 480): TimesheetDay[] {
  const sorted = [...events].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  const days = new Map<string, { worked: number; breaks: number; anomalies: string[] }>();
  const dayOf = (d: Date) => d.toISOString().slice(0, 10);
  const bucket = (key: string) => {
    let b = days.get(key);
    if (!b) {
      b = { worked: 0, breaks: 0, anomalies: [] };
      days.set(key, b);
    }
    return b;
  };

  let openIn: Date | null = null;
  let breakStart: Date | null = null;
  let breakTotal = 0;

  for (const e of sorted) {
    const t = e.occurredAt.getTime();
    switch (e.kind) {
      case 'CLOCK_IN':
        if (openIn) {
          bucket(dayOf(e.occurredAt)).anomalies.push('DUPLICATE_CLOCK_IN');
        } else {
          openIn = e.occurredAt;
          breakStart = null;
          breakTotal = 0;
        }
        break;
      case 'BREAK_START':
        if (openIn && !breakStart) breakStart = e.occurredAt;
        else bucket(dayOf(e.occurredAt)).anomalies.push('INVALID_BREAK_START');
        break;
      case 'BREAK_END':
        if (breakStart) {
          breakTotal += t - breakStart.getTime();
          breakStart = null;
        } else {
          bucket(dayOf(e.occurredAt)).anomalies.push('INVALID_BREAK_END');
        }
        break;
      case 'CLOCK_OUT':
        if (!openIn) {
          bucket(dayOf(e.occurredAt)).anomalies.push('CLOCK_OUT_WITHOUT_CLOCK_IN');
          break;
        }
        if (breakStart) {
          breakTotal += t - breakStart.getTime();
          breakStart = null;
          bucket(dayOf(openIn)).anomalies.push('BREAK_NOT_ENDED');
        }
        const b = bucket(dayOf(openIn));
        b.worked += (t - openIn.getTime() - breakTotal) / 60_000;
        b.breaks += breakTotal / 60_000;
        openIn = null;
        break;
    }
  }
  if (openIn) bucket(dayOf(openIn)).anomalies.push('OPEN_CLOCK_IN');

  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, b]) => {
      const worked = Math.max(0, Math.round(b.worked));
      return {
        date,
        workedMinutes: worked,
        breakMinutes: Math.round(b.breaks),
        overtimeMinutes: Math.max(0, worked - dailyOvertimeMinutes),
        anomalies: b.anomalies,
      };
    });
}
