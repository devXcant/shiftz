import { BadRequestException } from '@nestjs/common';

export function parseRange(query: { from?: string; to?: string }, defaultDays = 7): { from: Date; to: Date } {
  const from = query.from ? new Date(query.from) : startOfTodayUtc();
  const to = query.to ? new Date(query.to) : new Date(from.getTime() + defaultDays * 24 * 3600_000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) {
    throw new BadRequestException('Invalid date range: "to" must be after "from"');
  }
  if (to.getTime() - from.getTime() > 366 * 24 * 3600_000) {
    throw new BadRequestException('Date range cannot exceed 366 days');
  }
  return { from, to };
}

function startOfTodayUtc(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
