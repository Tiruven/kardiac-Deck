import { Redis } from '@upstash/redis';
import type { PresenceStatus } from '@card-game/shared';

interface RateBucket {
  count: number;
  resetAt: number;
}

export class PresenceService {
  private readonly redis: Redis | null;
  private readonly memoryPresence = new Map<string, PresenceStatus>();
  private readonly memoryRateLimits = new Map<string, RateBucket>();

  constructor() {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    this.redis = url && token ? new Redis({ url, token }) : null;
  }

  async setStatus(userId: string, status: PresenceStatus): Promise<void> {
    if (this.redis) {
      await this.redis.set(`presence:${userId}`, status, { ex: 3600 });
      return;
    }
    this.memoryPresence.set(userId, status);
  }

  async getStatus(userId: string): Promise<PresenceStatus> {
    if (this.redis) {
      const value = await this.redis.get<PresenceStatus>(`presence:${userId}`);
      return value ?? 'offline';
    }
    return this.memoryPresence.get(userId) ?? 'offline';
  }

  async getStatuses(userIds: readonly string[]): Promise<Record<string, PresenceStatus>> {
    const result: Record<string, PresenceStatus> = {};
    for (const id of userIds) {
      result[id] = await this.getStatus(id);
    }
    return result;
  }

  async consumeRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number,
  ): Promise<{ allowed: boolean; remaining: number }> {
    const now = Date.now();
    if (this.redis) {
      const bucketKey = `rl:${key}:${Math.floor(now / windowMs)}`;
      const count = await this.redis.incr(bucketKey);
      if (count === 1) {
        await this.redis.pexpire(bucketKey, windowMs);
      }
      return {
        allowed: count <= maxRequests,
        remaining: Math.max(0, maxRequests - count),
      };
    }

    const existing = this.memoryRateLimits.get(key);
    if (!existing || existing.resetAt <= now) {
      this.memoryRateLimits.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: Math.max(0, maxRequests - 1) };
    }
    existing.count += 1;
    return {
      allowed: existing.count <= maxRequests,
      remaining: Math.max(0, maxRequests - existing.count),
    };
  }
}
