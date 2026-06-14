import { Redis } from 'ioredis';
import { config } from './index.js';
import { logger } from '../observability/logger.js';

function createRedisClient(db: number, name: string): Redis {
  const client = new Redis(config.REDIS_URL, {
    db,
    lazyConnect: true,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy: (times: number) => Math.min(times * 100, 3000),
  });

  client.on('error', (err: Error) => {
    logger.error({ err, redisDb: db, name }, 'Redis client error');
  });

  client.on('connect', () => {
    logger.info({ redisDb: db, name }, 'Redis connected');
  });

  return client;
}

export const cacheRedis = createRedisClient(0, 'cache');

export const bullmqRedis = new Redis(config.REDIS_URL, {
  db: 1,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true,
  retryStrategy: (times: number) => Math.min(times * 100, 3000),
});

export const publisherRedis = createRedisClient(0, 'publisher');

export function createSubscriberRedis(): Redis {
  return createRedisClient(0, 'subscriber');
}
