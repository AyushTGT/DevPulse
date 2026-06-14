import { Worker } from 'bullmq';
import { bullmqConnection } from '../queues.js';
import { pool } from '../../config/database.js';
import { WebhookEventRepository } from '../../repositories/webhookEventRepository.js';
import { processPullRequestEvent, processPRReviewEvent } from '../processors/pullRequestProcessor.js';
import { processPushEvent } from '../processors/pushProcessor.js';
import { processCheckRunEvent } from '../processors/checkRunProcessor.js';
import { processDeploymentStatusEvent } from '../processors/deploymentProcessor.js';
import { webhookProcessingDuration, jobCounter } from '../../observability/metrics.js';
import { logger } from '../../observability/logger.js';
import type { WebhookJobData } from '../../types/jobs.js';
import type {
  PullRequestEvent,
  PullRequestReviewEvent,
  PushEvent,
  CheckRunEvent,
  DeploymentStatusEvent,
} from '../../types/github.js';

const webhookEventRepo = new WebhookEventRepository(pool);

export function createWebhookWorker() {
  const worker = new Worker<WebhookJobData>(
    'webhook-processing',
    async (job) => {
      const { webhookEventId, eventType, requestId } = job.data;
      const end = webhookProcessingDuration.startTimer({ event_type: eventType });

      const log = logger.child({ webhookEventId, eventType, requestId, jobId: job.id });
      log.debug('Processing webhook event');

      try {
        const webhookEvent = await pool
          .query<{ payload: Record<string, unknown> }>(
            'SELECT payload FROM webhook_events WHERE id = $1',
            [webhookEventId],
          )
          .then((r) => r.rows[0]);

        if (!webhookEvent) {
          throw new Error(`Webhook event ${webhookEventId} not found`);
        }

        const payload = webhookEvent.payload;

        switch (eventType) {
          case 'pull_request':
            await processPullRequestEvent(payload as unknown as PullRequestEvent, pool);
            break;
          case 'pull_request_review':
            await processPRReviewEvent(payload as unknown as PullRequestReviewEvent, pool);
            break;
          case 'push':
            await processPushEvent(payload as unknown as PushEvent, pool);
            break;
          case 'check_run':
            await processCheckRunEvent(payload as unknown as CheckRunEvent, pool);
            break;
          case 'deployment_status':
            await processDeploymentStatusEvent(payload as unknown as DeploymentStatusEvent, pool);
            break;
          default:
            log.debug({ eventType }, 'Unhandled webhook event type — skipping');
        }

        await webhookEventRepo.markProcessed(webhookEventId, 'processed');
        end({ status: 'success' });
        jobCounter.inc({ queue: 'webhook-processing', status: 'completed' });
        log.info('Webhook event processed successfully');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await webhookEventRepo.markProcessed(webhookEventId, 'failed', message).catch(() => {});
        end({ status: 'error' });
        jobCounter.inc({ queue: 'webhook-processing', status: 'failed' });
        log.error({ err }, 'Webhook event processing failed');
        throw err;
      }
    },
    {
      connection: bullmqConnection,
      concurrency: 5,
    },
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Webhook worker job permanently failed');
  });

  return worker;
}
