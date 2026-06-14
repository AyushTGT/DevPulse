import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { config } from './config/index.js';
import { logger } from './observability/logger.js';
import { httpRequestDuration } from './observability/metrics.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { router } from './routes/index.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: config.NODE_ENV === 'production',
    }),
  );

  app.use(
    cors({
      origin: config.CORS_ORIGIN,
      credentials: true,
    }),
  );

  app.use(requestIdMiddleware);

  app.use(
    pinoHttp({
      logger,
      customProps: (req) => ({ requestId: req.headers['x-request-id'] }),
      quietReqLogger: true,
    }),
  );

  app.use((req, res, next) => {
    const end = httpRequestDuration.startTimer({ method: req.method });
    res.on('finish', () => {
      end({ route: req.route?.path ?? req.path, status_code: String(res.statusCode) });
    });
    next();
  });

  app.use('/api', apiRateLimiter);

  app.use(express.json({ limit: '1mb' }));

  app.use('/', router);

  app.use(errorHandler);

  return app;
}
