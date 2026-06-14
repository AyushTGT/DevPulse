import { Router } from 'express';
import { healthRouter } from './health.js';
import { webhooksRouter } from './webhooks.js';
import { activityRouter } from './activity.js';
import { pullRequestsRouter } from './pullRequests.js';
import { metricsRouter } from './metrics.js';
import { developersRouter } from './developers.js';
import { notificationsRouter } from './notifications.js';

const router = Router();

router.use('/', healthRouter);
router.use('/', webhooksRouter);
router.use('/', activityRouter);
router.use('/', pullRequestsRouter);
router.use('/', metricsRouter);
router.use('/', developersRouter);
router.use('/', notificationsRouter);

export { router };
