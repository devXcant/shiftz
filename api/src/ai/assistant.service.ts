import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../common/audit';
import { TenantContext } from '../common/decorators';
import { Permission, permissionsFor } from '../common/permissions';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { AttendanceKind, buildTimesheet } from '../attendance/rules';
import { ChatMessage, LLM, LlmClient } from './llm';

export type Intent = 'active_employees' | 'unfilled_shifts' | 'expiring_licences' | 'hours_last_week' | 'attendance_flags';

interface IntentDef {
  intent: Intent;
  pattern: RegExp;
  permission: Permission;
  label: string;
}

/** Each intent is a fixed, read-only query with the permission it needs. The model never builds queries. */
const INTENTS: IntentDef[] = [
  { intent: 'active_employees', pattern: /active|how many (workers|staff|employees)|headcount/, permission: Permission.EMPLOYEES_READ, label: 'Active employees' },
  { intent: 'unfilled_shifts', pattern: /unfilled|uncovered|open shift|not (yet )?staffed|tomorrow/, permission: Permission.SHIFTS_READ, label: 'Unfilled shifts in the next 24 hours' },
  { intent: 'expiring_licences', pattern: /licen[cs]e|sia|expir/, permission: Permission.EMPLOYEES_READ, label: 'SIA licences expiring within 30 days or already expired' },
  { intent: 'hours_last_week', pattern: /hours|timesheet|worked/, permission: Permission.TIMESHEETS_READ, label: 'Hours worked in the last 7 days' },
  { intent: 'attendance_flags', pattern: /flag|late|attendance|geofence|problem/, permission: Permission.ATTENDANCE_READ, label: 'Attendance flags in the last 7 days' },
];

export interface AssistantAnswer {
  intent: Intent | 'unknown' | 'denied';
  answer: string;
  aiGenerated: boolean;
  data: unknown;
}

const DAY = 24 * 3600_000;

@Injectable()
export class AssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(LLM) private readonly llm: LlmClient | null,
  ) {}

  async ask(tenant: TenantContext, question: string): Promise<AssistantAnswer> {
    const q = question.toLowerCase();
    const def = INTENTS.find((i) => i.pattern.test(q));

    if (!def) {
      await this.log(tenant, 'unknown');
      return {
        intent: 'unknown',
        answer: `I can answer questions about: ${INTENTS.map((i) => i.label.toLowerCase()).join('; ')}.`,
        aiGenerated: false,
        data: null,
      };
    }

    if (!permissionsFor(tenant.roles).has(def.permission)) {
      await this.log(tenant, 'denied', def.intent);
      return { intent: 'denied', answer: 'You do not have permission to view that information.', aiGenerated: false, data: null };
    }

    const data = await this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, (tx) =>
      this.runQuery(tx, def.intent),
    );
    const summary = summarise(def.intent, data);

    let answer = summary;
    let aiGenerated = false;
    if (this.llm) {
      try {
        answer = await this.llm.chat(buildPrompt(question, def.label, data));
        aiGenerated = true;
      } catch {
        answer = `${summary} (The AI model is unavailable, so this is the plain figure.)`;
      }
    }
    await this.log(tenant, 'answered', def.intent, aiGenerated);
    return { intent: def.intent, answer, aiGenerated, data };
  }

  private async runQuery(tx: Tx, intent: Intent) {
    const now = new Date();
    switch (intent) {
      case 'active_employees': {
        const count = await tx.employee.count({ where: { status: 'ACTIVE' } });
        return { activeEmployees: count };
      }
      case 'unfilled_shifts': {
        const until = new Date(now.getTime() + DAY);
        const shifts = await tx.shift.findMany({
          where: { status: { not: 'CANCELLED' }, startsAt: { gte: now, lt: until } },
          select: {
            title: true,
            startsAt: true,
            requiredHeadcount: true,
            _count: { select: { assignments: { where: { status: { not: 'CANCELLED' } } } } },
          },
        });
        const unfilled = shifts
          .filter((s) => s._count.assignments < s.requiredHeadcount)
          .map((s) => ({ title: s.title, startsAt: s.startsAt.toISOString(), open: s.requiredHeadcount - s._count.assignments }));
        return { unfilledShifts: unfilled };
      }
      case 'expiring_licences': {
        const limit = new Date(now.getTime() + 30 * DAY);
        const rows = await tx.employee.findMany({
          where: { siaExpiresOn: { lte: limit }, status: { in: ['ACTIVE', 'PENDING_ONBOARDING', 'ON_LEAVE'] } },
          select: { firstName: true, lastName: true, siaExpiresOn: true },
          orderBy: { siaExpiresOn: 'asc' },
        });
        return {
          licences: rows.map((r) => ({
            name: `${r.firstName} ${r.lastName}`,
            expires: r.siaExpiresOn!.toISOString().slice(0, 10),
            expired: r.siaExpiresOn!.getTime() < now.getTime(),
          })),
        };
      }
      case 'hours_last_week': {
        const from = new Date(now.getTime() - 7 * DAY);
        const events = await tx.attendanceEvent.findMany({
          where: { occurredAt: { gte: from, lte: now } },
          orderBy: { occurredAt: 'asc' },
          select: { employeeId: true, type: true, occurredAt: true },
        });
        const byEmployee = new Map<string, { kind: AttendanceKind; occurredAt: Date }[]>();
        for (const e of events) {
          const list = byEmployee.get(e.employeeId) ?? [];
          list.push({ kind: e.type as AttendanceKind, occurredAt: e.occurredAt });
          byEmployee.set(e.employeeId, list);
        }
        let workedMinutes = 0;
        for (const list of byEmployee.values()) {
          for (const day of buildTimesheet(list)) workedMinutes += day.workedMinutes;
        }
        return { workedHours: Math.round((workedMinutes / 60) * 10) / 10, employeesWithEvents: byEmployee.size };
      }
      case 'attendance_flags': {
        const from = new Date(now.getTime() - 7 * DAY);
        const events = await tx.attendanceEvent.findMany({
          where: { occurredAt: { gte: from, lte: now }, flags: { isEmpty: false } },
          select: { flags: true },
        });
        const counts: Record<string, number> = {};
        for (const e of events) for (const f of e.flags) counts[f] = (counts[f] ?? 0) + 1;
        return { flaggedEvents: events.length, flagCounts: counts };
      }
    }
  }

  private async log(tenant: TenantContext, outcome: string, intent?: string, aiGenerated = false) {
    await this.prisma.withContext({ orgId: tenant.organisationId, userId: tenant.userId }, (tx) =>
      this.audit.record(tx, {
        organisationId: tenant.organisationId,
        actorUserId: tenant.userId,
        action: 'ai.query',
        entityType: 'assistant',
        metadata: { outcome, intent: intent ?? null, aiGenerated },
      }),
    );
  }
}

function summarise(intent: Intent, data: any): string {
  switch (intent) {
    case 'active_employees':
      return `There are ${data.activeEmployees} active employees.`;
    case 'unfilled_shifts':
      return data.unfilledShifts.length === 0
        ? 'No unfilled shifts in the next 24 hours.'
        : `${data.unfilledShifts.length} shift(s) need cover in the next 24 hours: ${data.unfilledShifts
            .map((s: any) => `${s.title} (${s.open} open)`)
            .join(', ')}.`;
    case 'expiring_licences':
      if (data.licences.length === 0) return 'No SIA licences expire within 30 days.';
      return data.licences.map((l: any) => `${l.name}: ${l.expired ? 'expired' : 'expires'} ${l.expires}`).join('; ') + '.';
    case 'hours_last_week':
      return `Employees worked ${data.workedHours} hours in the last 7 days across ${data.employeesWithEvents} people.`;
    case 'attendance_flags':
      return data.flaggedEvents === 0
        ? 'No attendance flags in the last 7 days.'
        : `${data.flaggedEvents} clock events were flagged for review in the last 7 days.`;
  }
}

function buildPrompt(question: string, label: string, data: unknown): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        'You are the Ayorshiftz workforce assistant. Reply in one or two plain sentences. Use only the figures and names in the data. Never invent figures. Do not mention JSON or the data itself. If the data cannot answer the question, say that in one sentence.',
    },
    { role: 'user', content: `Question: ${question}\nTopic: ${label}\nData (JSON): ${JSON.stringify(data)}` },
  ];
}
