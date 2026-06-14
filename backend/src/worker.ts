import { logger } from './observability/logger.js';
import { checkDatabaseConnection } from './config/database.js';
import { publisherRedis } from './config/redis.js';
import { createWebhookWorker } from './jobs/workers/webhookWorker.js';
import { createNotificationWorker } from './jobs/workers/notificationWorker.js';
import { createMetricsWorker } from './jobs/workers/metricsWorker.js';
import { registerScheduledJobs } from './jobs/schedulers.js';
import { startWebSocketSubscriber } from './websocket/subscriber.js';

async function startWorker(): Promise<void> {
  await checkDatabaseConnection();
  logger.info('Worker: database connection verified');

  await publisherRedis.connect();
  logger.info('Worker: Redis publisher connected');

  const webhookWorker = createWebhookWorker();
  const notificationWorker = createNotificationWorker();
  const metricsWorker = createMetricsWorker();

  await registerScheduledJobs();

  logger.info('DevPulse worker started — processing jobs');

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Worker shutdown signal received');
    await Promise.all([
      webhookWorker.close(),
      notificationWorker.close(),
      metricsWorker.close(),
    ]);
    await publisherRedis.quit();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

startWorker().catch((err) => {
  logger.error({ err }, 'Failed to start worker');
  process.exit(1);
});
