import { metricsQueue } from './queues.js';
import { logger } from '../observability/logger.js';

export async function registerScheduledJobs(): Promise<void> {
  await metricsQueue.upsertJobScheduler(
    'health-score-recompute',
    { every: 15 * 60 * 1000 },
    {
      name: 'recompute',
      data: { requestId: 'scheduler' },
    },
  );

  await metricsQueue.upsertJobScheduler(
    'stale-pr-scan',
    { every: 30 * 60 * 1000 },
    {
      name: 'stale-scan',
      data: { requestId: 'scheduler' },
    },
  );

  logger.info('Scheduled jobs registered');
}
