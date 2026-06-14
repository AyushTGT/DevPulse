import { Queue } from 'bullmq';
import { config } from '../config/index.js';
import type { WebhookJobData, NotificationJobData, MetricsAggregationJobData } from '../types/jobs.js';

function parseBullMQConnection() {
  const url = new URL(config.REDIS_URL);
  return {
    host: url.hostname,
    port: parseInt(url.port || '6379', 10),
    password: url.password || undefined,
    db: 1,
    maxRetriesPerRequest: null as null,
    enableReadyCheck: false,
  };
}

export const bullmqConnection = parseBullMQConnection();

const defaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 1000 },
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 500 },
};

export const webhookQueue = new Queue<WebhookJobData>('webhook-processing', {
  connection: bullmqConnection,
  defaultJobOptions,
});

export const notificationQueue = new Queue<NotificationJobData>('notifications', {
  connection: bullmqConnection,
  defaultJobOptions: { ...defaultJobOptions, attempts: 3 },
});

export const metricsQueue = new Queue<MetricsAggregationJobData>('metrics-aggregation', {
  connection: bullmqConnection,
  defaultJobOptions,
});
