export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export interface RateLimiter {
  check(key: string, maxRequests: number, windowMs: number, consume?: boolean): Promise<RateLimitResult>;
  record(key: string, windowMs: number): Promise<void>;
  reset(key: string): Promise<void>;
}

export class MemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, number[]>();

  private prune(key: string, windowMs: number, now: number): number[] {
    const arr = this.buckets.get(key) ?? [];
    const cutoff = now - windowMs;
    const kept = arr.filter((t) => t > cutoff);
    if (kept.length === 0) {
      this.buckets.delete(key);
    } else {
      this.buckets.set(key, kept);
    }
    return kept;
  }

  async check(
    key: string,
    maxRequests: number,
    windowMs: number,
    consume = true,
  ): Promise<RateLimitResult> {
    const now = Date.now();
    const hits = this.prune(key, windowMs, now);
    if (hits.length >= maxRequests) {
      const oldest = hits[0] ?? now;
      const retryMs = Math.max(1000, windowMs - (now - oldest));
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        remaining: 0,
      };
    }
    if (consume) {
      hits.push(now);
      this.buckets.set(key, hits);
    }
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, maxRequests - hits.length),
    };
  }

  async record(key: string, windowMs: number): Promise<void> {
    const now = Date.now();
    const hits = this.prune(key, windowMs, now);
    hits.push(now);
    this.buckets.set(key, hits);
  }

  async reset(key: string): Promise<void> {
    this.buckets.delete(key);
  }
}

export class RedisRateLimiter implements RateLimiter {
  private readonly redis: {
    zremrangebyscore(key: string, min: string | number, max: string | number): Promise<number>;
    zcard(key: string): Promise<number>;
    zrange(key: string, start: number, stop: number, withScores?: 'WITHSCORES'): Promise<string[]>;
    zadd(key: string, score: number, member: string): Promise<number>;
    pexpire(key: string, ms: number): Promise<number>;
    del(key: string): Promise<number>;
  };

  constructor(redisClient: RedisRateLimiter['redis']) {
    this.redis = redisClient;
  }

  async check(
    key: string,
    maxRequests: number,
    windowMs: number,
    consume = true,
  ): Promise<RateLimitResult> {
    const now = Date.now();
    const rk = `rl:${key}`;
    await this.redis.zremrangebyscore(rk, 0, now - windowMs);
    const count = await this.redis.zcard(rk);
    if (count >= maxRequests) {
      const oldest = await this.redis.zrange(rk, 0, 0, 'WITHSCORES');
      const oldestTs = oldest.length >= 2 ? Number(oldest[1]) : now;
      const retryMs = Math.max(1000, windowMs - (now - oldestTs));
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        remaining: 0,
      };
    }
    if (consume) {
      await this.redis.zadd(rk, now, `${now}:${Math.random().toString(36).slice(2, 8)}`);
      await this.redis.pexpire(rk, windowMs);
    }
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, maxRequests - (consume ? count + 1 : count)),
    };
  }

  async record(key: string, windowMs: number): Promise<void> {
    const now = Date.now();
    const rk = `rl:${key}`;
    await this.redis.zremrangebyscore(rk, 0, now - windowMs);
    await this.redis.zadd(rk, now, `${now}:${Math.random().toString(36).slice(2, 8)}`);
    await this.redis.pexpire(rk, windowMs);
  }

  async reset(key: string): Promise<void> {
    await this.redis.del(`rl:${key}`);
  }
}
