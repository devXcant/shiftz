import { CanActivate, ExecutionContext, HttpException, HttpStatus, Inject, Injectable, Module, Global, SetMetadata } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import IORedis from 'ioredis';

export const RATE_LIMIT_KEY = 'rateLimit';
export const REDIS = Symbol('REDIS');
export const RATE_STORE = Symbol('RATE_STORE');

/** Limits a route to `limit` requests per client IP within `windowSeconds`. */
export const RateLimit = (limit: number, windowSeconds: number) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSeconds });

export interface RateStore {
  /** Increments the counter for `key` and returns the count inside the current window. */
  hit(key: string, windowSeconds: number): Promise<number>;
}

export class MemoryRateStore implements RateStore {
  private readonly counters = new Map<string, { count: number; resetAt: number }>();

  async hit(key: string, windowSeconds: number): Promise<number> {
    const now = Date.now();
    const current = this.counters.get(key);
    if (!current || current.resetAt <= now) {
      this.counters.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      return 1;
    }
    current.count++;
    return current.count;
  }
}

/** Shared across API instances, so the limit holds when the service runs on several containers. */
export class RedisRateStore implements RateStore {
  constructor(private readonly redis: IORedis) {}

  async hit(key: string, windowSeconds: number): Promise<number> {
    const count = await this.redis.incr(`rl:${key}`);
    if (count === 1) await this.redis.expire(`rl:${key}`, windowSeconds);
    return count;
  }
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(RATE_STORE) private readonly store: RateStore,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.get<{ limit: number; windowSeconds: number } | undefined>(RATE_LIMIT_KEY, ctx.getHandler());
    if (!policy) return true;
    const req = ctx.switchToHttp().getRequest();
    const route = `${req.method} ${req.route?.path ?? req.path}`;
    const count = await this.store.hit(`${route}:${req.ip}`, policy.windowSeconds);
    if (count > policy.limit) {
      throw new HttpException('Too many attempts. Please wait a few minutes and try again.', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      useFactory: () => (process.env.REDIS_URL ? new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null }) : null),
    },
    {
      provide: RATE_STORE,
      inject: [REDIS],
      useFactory: (redis: IORedis | null): RateStore => (redis ? new RedisRateStore(redis) : new MemoryRateStore()),
    },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
  exports: [REDIS, RATE_STORE],
})
export class RateLimitModule {}
