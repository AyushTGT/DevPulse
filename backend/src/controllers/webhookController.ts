import type { Request, Response } from 'express';
import { config } from '../config/index.js';
import { ingestWebhookEvent } from '../services/webhookService.js';
import { logger } from '../observability/logger.js';

export async function handleGitHubWebhook(req: Request, res: Response): Promise<void> {
  const rawBody = req.body as Buffer;
  const requestId = req.headers['x-request-id'] as string;

  const result = await ingestWebhookEvent(
    rawBody,
    {
      signature: req.headers['x-hub-signature-256'] as string | undefined,
      deliveryId: req.headers['x-github-delivery'] as string | undefined,
      eventType: req.headers['x-github-event'] as string | undefined,
    },
    config.GITHUB_WEBHOOK_SECRET,
    requestId,
  );

  logger.debug({ result, requestId }, 'Webhook accepted');

  res.status(200).json({
    data: {
      accepted: result.accepted,
      eventId: result.eventId,
      deduplicated: result.deduplicated,
    },
  });
}
