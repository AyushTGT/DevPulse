import { cacheRedis } from '../config/redis.js';
import { cacheCounter } from '../observability/metrics.js';

// Cache key schema (single source of truth):
//   devpulse:pr:{prId}                          TTL: 60s
//   devpulse:repo:activity:{repoId}:{window}    TTL: 300s
//   devpulse:dev:stats:{devId}:{window}         TTL: 120s
//   devpulse:repo:metrics:{repoId}              TTL: 300s
//   devpulse:notif:rules:{repoId}               TTL: 60s

export const CacheKeys = {
  pr: (id: string) => `devpulse:pr:${id}`,
  repoActivity: (id: string, window: string) => `devpulse:repo:activity:${id}:${window}`,
  devStats: (id: string, window: string) => `devpulse:dev:stats:${id}:${window}`,
  repoMetrics: (id: string) => `devpulse:repo:metrics:${id}`,
  notifRules: (repoId: string) => `devpulse:notif:rules:${repoId}`,
} as const;

export async function cacheGet<T>(key: string): Promise<T | null> {
  const val = await cacheRedis.get(key);
  if (val === null) {
    cacheCounter.inc({ operation: 'get', result: 'miss' });
    return null;
  }
  cacheCounter.inc({ operation: 'get', result: 'hit' });
  return JSON.parse(val) as T;
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  await cacheRedis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  cacheCounter.inc({ operation: 'set', result: 'ok' });
}

export async function cacheInvalidate(key: string): Promise<void> {
  await cacheRedis.del(key);
}

export async function cacheInvalidatePattern(pattern: string): Promise<void> {
  const keys: string[] = [];
  let cursor = '0';
  do {
    const [nextCursor, found] = await cacheRedis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
    cursor = nextCursor;
    keys.push(...found);
  } while (cursor !== '0');

  if (keys.length > 0) {
    await cacheRedis.del(...keys);
  }
}
