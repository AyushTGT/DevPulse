import http from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './observability/logger.js';
import { checkDatabaseConnection } from './config/database.js';
import { cacheRedis, publisherRedis } from './config/redis.js';
import { createWebSocketServer } from './websocket/server.js';
import { startWebSocketSubscriber } from './websocket/subscriber.js';

async function start(): Promise<void> {
  await checkDatabaseConnection();
  logger.info('Database connection verified');

  await cacheRedis.connect();
  await publisherRedis.connect();
  logger.info('Redis connections established');

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = createWebSocketServer(httpServer);
  startWebSocketSubscriber(io);

  httpServer.listen(config.PORT, () => {
    logger.info({ port: config.PORT, env: config.NODE_ENV }, 'DevPulse API server started');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutdown signal received');
    httpServer.close(async () => {
      await io.close();
      await cacheRedis.quit();
      await publisherRedis.quit();
      logger.info('Server shut down cleanly');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
