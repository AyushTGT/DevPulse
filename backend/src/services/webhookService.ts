import { verifyGitHubSignature } from '../utils/crypto.js';
import { UnauthorizedError, ConflictError } from '../utils/errors.js';
import { WebhookEventRepository } from '../repositories/webhookEventRepository.js';
import { webhookQueue } from '../jobs/queues.js';
import { pool } from '../config/database.js';
import { logger } from '../observability/logger.js';

const webhookEventRepo = new WebhookEventRepository(pool);

export interface IngestResult {
  accepted: boolean;
  eventId: string;
  deduplicated: boolean;
}

export async function ingestWebhookEvent(
  rawBody: Buffer,
  headers: {
    signature: string | undefined;
    deliveryId: string | undefined;
    eventType: string | undefined;
  },
  webhookSecret: string,
  requestId: string,
): Promise<IngestResult> {
  if (!verifyGitHubSignature(rawBody, headers.signature, webhookSecret)) {
    throw new UnauthorizedError('Invalid webhook signature');
  }

  const deliveryId = headers.deliveryId;
  const eventType = headers.eventType;

  if (!deliveryId) {
    throw new UnauthorizedError('Missing X-GitHub-Delivery header');
  }
  if (!eventType) {
    throw new UnauthorizedError('Missing X-GitHub-Event header');
  }

  const existing = await webhookEventRepo.findByDeliveryId(deliveryId);
  if (existing) {
    logger.debug({ deliveryId, eventType }, 'Duplicate webhook delivery — skipping');
    return { accepted: true, eventId: existing.id, deduplicated: true };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new ConflictError('Webhook payload is not valid JSON');
  }

  const repoFullName = extractRepoFullName(payload);

  const event = await webhookEventRepo.create({
    deliveryId,
    eventType,
    repoFullName,
    payload,
  });

  await webhookQueue.add(
    'process',
    { webhookEventId: event.id, eventType, repoFullName, requestId },
    { jobId: `webhook:${deliveryId}` },
  );

  logger.info({ deliveryId, eventType, repoFullName, eventId: event.id }, 'Webhook event ingested');

  return { accepted: true, eventId: event.id, deduplicated: false };
}

function extractRepoFullName(payload: Record<string, unknown>): string | null {
  const repo = payload['repository'];
  if (repo && typeof repo === 'object' && 'full_name' in repo) {
    return (repo as { full_name: string }).full_name;
  }
  return null;
}
