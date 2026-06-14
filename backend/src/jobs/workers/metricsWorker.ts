import { Worker } from 'bullmq';
import { bullmqConnection } from '../queues.js';
import { recomputeHealthScores } from '../../services/metricsService.js';
import { PullRequestRepository } from '../../repositories/pullRequestRepository.js';
import { NotificationRuleRepository } from '../../repositories/notificationRuleRepository.js';
import { notificationQueue } from '../queues.js';
import { pool } from '../../config/database.js';
import { jobCounter } from '../../observability/metrics.js';
import { logger } from '../../observability/logger.js';

const prRepo = new PullRequestRepository(pool);
const ruleRepo = new NotificationRuleRepository(pool);

export function createMetricsWorker() {
  const worker = new Worker(
    'metrics-aggregation',
    async (job) => {
      if (job.name === 'recompute') {
        const count = await recomputeHealthScores();
        logger.info({ count }, 'Health scores recomputed');
        jobCounter.inc({ queue: 'metrics-aggregation', status: 'completed' });
      }

      if (job.name === 'stale-scan') {
        const stalePRs = await prRepo.findStalePRs(24);
        logger.info({ count: stalePRs.length }, 'Stale PR scan complete');

        for (const pr of stalePRs) {
          const rules = await ruleRepo.findActiveByRepo(pr.repoId);
          const staleRules = rules.filter((r) => r.eventType === 'pr_stale');
          for (const rule of staleRules) {
            await notificationQueue.add('notify', {
              ruleId: rule.id,
              entityType: 'pull_request',
              entityId: pr.id,
              repoId: pr.repoId,
              requestId: 'stale-scan',
            });
          }
        }
        jobCounter.inc({ queue: 'metrics-aggregation', status: 'completed' });
      }
    },
    { connection: bullmqConnection, concurrency: 1 },
  );

  worker.on('failed', (job, err) => {
    jobCounter.inc({ queue: 'metrics-aggregation', status: 'failed' });
    logger.error({ jobId: job?.id, err }, 'Metrics worker job failed');
  });

  return worker;
}
