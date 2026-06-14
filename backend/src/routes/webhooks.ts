import express, { Router } from 'express';
import { handleGitHubWebhook } from '../controllers/webhookController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { webhookRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post(
  '/webhooks/github',
  webhookRateLimiter,
  express.raw({ type: 'application/json', limit: '5mb' }),
  asyncHandler(handleGitHubWebhook),
);

export { router as webhooksRouter };
