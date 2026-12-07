import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

export type Tx = Prisma.TransactionClient;

export interface RlsContext {
  orgId?: string | null;
  userId?: string | null;
  /** Only for trusted background jobs and platform-admin code paths. */
  system?: boolean;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Runs `fn` in a transaction with PostgreSQL RLS settings applied.
   * set_config(..., true) is transaction-local, so pooled connections never leak tenant context.
   */
  withContext<T>(ctx: RlsContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT
          set_config('app.current_org', ${ctx.orgId ?? ''}, true),
          set_config('app.current_user', ${ctx.userId ?? ''}, true),
          set_config('app.system', ${ctx.system ? 'on' : 'off'}, true)`;
        return fn(tx);
      },
      { timeout: 15000, maxWait: 5000 },
    );
  }
}
