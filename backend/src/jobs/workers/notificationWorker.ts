import { Worker } from 'bullmq';
import { bullmqConnection } from '../queues.js';
import { NotificationRuleRepository } from '../../repositories/notificationRuleRepository.js';
import { pool } from '../../config/database.js';
import { dispatchNotification } from '../../services/notificationService.js';
import { jobCounter } from '../../observability/metrics.js';
import { logger } from '../../observability/logger.js';
import type { NotificationJobData } from '../../types/jobs.js';

const ruleRepo = new NotificationRuleRepository(pool);

export function createNotificationWorker() {
  const worker = new Worker<NotificationJobData>(
    'notifications',
    async (job) => {
      const { ruleId, entityType, entityId } = job.data;

      const rule = await ruleRepo.findById(ruleId);
      if (!rule) {
        logger.warn({ ruleId }, 'Notification rule not found — skipping job');
        return;
      }

      await dispatchNotification(rule, entityType, entityId);
      jobCounter.inc({ queue: 'notifications', status: 'completed' });
    },
    { connection: bullmqConnection, concurrency: 3 },
  );

  worker.on('failed', (job, err) => {
    jobCounter.inc({ queue: 'notifications', status: 'failed' });
    logger.error({ jobId: job?.id, err }, 'Notification worker job failed');
  });

  return worker;
}
