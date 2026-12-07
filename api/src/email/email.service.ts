import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { EMAIL_PROVIDER, EmailNotConfiguredError, EmailProvider } from './providers';
import { EmailTemplate, renderEmail } from './templates';

export const MAX_EMAIL_ATTEMPTS = 5;

export interface EnqueueInput {
  organisationId: string | null;
  to: string;
  template: EmailTemplate;
  data: Record<string, string>;
  /** Stable key per business event. A second enqueue with the same key is a no-op. */
  idempotencyKey: string;
}

export interface DispatchSummary {
  sent: number;
  failed: number;
  deferred: number;
}

export function retryDelayMs(attempt: number): number {
  return Math.min(2 ** attempt * 60_000, 6 * 60 * 60_000);
}

/**
 * Transactional outbox. Callers enqueue inside the same database transaction as the
 * business change, so an email exists if and only if the change committed. A worker
 * delivers queued messages and records the provider's response; nothing is marked SENT
 * until the provider returns a message id.
 */
@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailService.name);
  private timer?: NodeJS.Timeout;
  private queue?: Queue;
  private worker?: Worker;
  private connections: IORedis[] = [];

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
  ) {}

  onModuleInit(): void {
    const interval = Number(process.env.EMAIL_WORKER_INTERVAL_MS ?? 0);
    if (process.env.NODE_ENV === 'test' || interval <= 0) return;
    if (process.env.REDIS_URL) {
      this.startQueueWorker(process.env.REDIS_URL, interval);
      return;
    }
    this.timer = setInterval(() => {
      this.dispatchDue().catch((err) => this.logger.error(`Email dispatch failed: ${err.message}`));
    }, interval);
    this.timer.unref();
  }

  /**
   * With Redis, one repeatable BullMQ job drives delivery, so a scaled-out API never
   * runs the same dispatch in parallel from several containers.
   */
  private startQueueWorker(url: string, interval: number): void {
    const queueConnection = new IORedis(url, { maxRetriesPerRequest: null });
    const workerConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.connections = [queueConnection, workerConnection];
    this.queue = new Queue('email-dispatch', { connection: queueConnection });
    this.worker = new Worker(
      'email-dispatch',
      async () => {
        const summary = await this.dispatchDue();
        if (summary.sent || summary.failed) this.logger.log(`Email dispatch: ${JSON.stringify(summary)}`);
        return summary;
      },
      { connection: workerConnection },
    );
    this.worker.on('failed', (_job, err) => this.logger.error(`Email job failed: ${err.message}`));
    this.queue
      .upsertJobScheduler('dispatch', { every: interval }, { name: 'dispatch' })
      .catch((err: Error) => this.logger.error(`Could not schedule email dispatch: ${err.message}`));
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.worker?.close();
    await this.queue?.close();
    await Promise.all(this.connections.map((c) => c.quit()));
  }

  async enqueue(tx: Tx, input: EnqueueInput): Promise<void> {
    const org = input.organisationId
      ? await tx.organisation.findUnique({
          where: { id: input.organisationId },
          select: { name: true, brandColour: true },
        })
      : null;
    const rendered = renderEmail(input.template, input.data, {
      orgName: org?.name ?? 'Ayorshiftz',
      brandColour: org?.brandColour,
    });
    await tx.emailMessage.upsert({
      where: { idempotencyKey: input.idempotencyKey },
      create: {
        organisationId: input.organisationId,
        toAddress: input.to,
        template: input.template,
        subject: rendered.subject,
        html: rendered.html,
        idempotencyKey: input.idempotencyKey,
      },
      update: {},
    });
  }

  /** Delivers due messages. Safe to run from several workers: each message is claimed with an optimistic update. */
  async dispatchDue(options: { now?: Date; limit?: number } = {}): Promise<DispatchSummary> {
    const now = options.now ?? new Date();
    const summary: DispatchSummary = { sent: 0, failed: 0, deferred: 0 };
    const from = process.env.EMAIL_FROM ?? 'Ayorshiftz <no-reply@ayorshiftz.com>';

    const due = await this.prisma.withContext({ system: true }, (tx) =>
      tx.emailMessage.findMany({
        where: { status: 'QUEUED', nextAttemptAt: { lte: now } },
        orderBy: { nextAttemptAt: 'asc' },
        take: options.limit ?? 50,
      }),
    );

    for (const msg of due) {
      const claimed = await this.prisma.withContext({ system: true }, (tx) =>
        tx.emailMessage.updateMany({
          where: { id: msg.id, status: 'QUEUED', attempts: msg.attempts },
          data: { attempts: { increment: 1 } },
        }),
      );
      if (claimed.count === 0) continue;
      const attempt = msg.attempts + 1;

      try {
        const { providerMessageId } = await this.provider.send({
          from,
          to: msg.toAddress,
          subject: msg.subject,
          html: msg.html,
          idempotencyKey: msg.idempotencyKey,
        });
        await this.prisma.withContext({ system: true }, (tx) =>
          tx.emailMessage.update({
            where: { id: msg.id },
            data: { status: 'SENT', sentAt: new Date(), providerMessageId, lastError: null },
          }),
        );
        summary.sent++;
      } catch (err) {
        const message = (err as Error).message.slice(0, 500);
        if (err instanceof EmailNotConfiguredError) {
          await this.prisma.withContext({ system: true }, (tx) =>
            tx.emailMessage.update({
              where: { id: msg.id },
              data: { attempts: msg.attempts, lastError: message },
            }),
          );
          summary.deferred++;
          break;
        }
        const exhausted = attempt >= MAX_EMAIL_ATTEMPTS;
        await this.prisma.withContext({ system: true }, (tx) =>
          tx.emailMessage.update({
            where: { id: msg.id },
            data: {
              status: exhausted ? 'FAILED' : 'QUEUED',
              lastError: message,
              nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempt)),
            },
          }),
        );
        summary.failed++;
      }
    }
    return summary;
  }
}
