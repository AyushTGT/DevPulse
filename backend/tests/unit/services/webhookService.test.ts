import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHmac } from 'crypto';

const mocks = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockFindByDeliveryId: vi.fn(),
  mockQueueAdd: vi.fn(),
}));

vi.mock('../../../src/config/database.js', () => ({ pool: {} }));
vi.mock('../../../src/config/redis.js', () => ({
  cacheRedis: {},
  publisherRedis: {},
  bullmqRedis: {},
}));
vi.mock('../../../src/observability/logger.js', () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../../../src/observability/metrics.js', () => ({
  webhookProcessingDuration: { observe: vi.fn(), startTimer: vi.fn(() => vi.fn()) },
  dbQueryDuration: { observe: vi.fn(), startTimer: vi.fn(() => vi.fn()) },
  notificationCounter: { inc: vi.fn() },
  wsConnectionCount: { inc: vi.fn(), dec: vi.fn() },
  cacheCounter: { inc: vi.fn() },
  jobCounter: { inc: vi.fn() },
  httpRequestDuration: { observe: vi.fn(), startTimer: vi.fn(() => vi.fn()) },
  register: { metrics: vi.fn(async () => ''), contentType: 'text/plain' },
}));
vi.mock('../../../src/repositories/webhookEventRepository.js', () => ({
  WebhookEventRepository: vi.fn(() => ({
    create: mocks.mockCreate,
    findByDeliveryId: mocks.mockFindByDeliveryId,
    markProcessed: vi.fn(),
  })),
}));
vi.mock('../../../src/jobs/queues.js', () => ({
  webhookQueue: { add: mocks.mockQueueAdd },
  notificationQueue: { add: vi.fn() },
  metricsQueue: { add: vi.fn() },
}));

import { ingestWebhookEvent } from '../../../src/services/webhookService.js';
import { UnauthorizedError } from '../../../src/utils/errors.js';

const SECRET = 'test-webhook-secret-32-chars-long!!';
const PAYLOAD_OBJ = { action: 'opened', repository: { full_name: 'org/repo' } };
const PAYLOAD_BUF = Buffer.from(JSON.stringify(PAYLOAD_OBJ));

function makeSignature(body: Buffer): string {
  return `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`;
}

const BASE_HEADERS = {
  signature: makeSignature(PAYLOAD_BUF),
  deliveryId: 'delivery-abc-123',
  eventType: 'pull_request',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mockFindByDeliveryId.mockResolvedValue(null);
  mocks.mockCreate.mockResolvedValue({ id: 'event-uuid-001' });
  mocks.mockQueueAdd.mockResolvedValue({ id: 'job-001' });
});

describe('ingestWebhookEvent', () => {
  it('accepts a valid webhook and enqueues a job', async () => {
    const result = await ingestWebhookEvent(PAYLOAD_BUF, BASE_HEADERS, SECRET, 'req-001');

    expect(result.accepted).toBe(true);
    expect(result.deduplicated).toBe(false);
    expect(result.eventId).toBe('event-uuid-001');
    expect(mocks.mockCreate).toHaveBeenCalledOnce();
    expect(mocks.mockQueueAdd).toHaveBeenCalledWith(
      'process',
      expect.objectContaining({ eventType: 'pull_request' }),
      expect.objectContaining({ jobId: 'webhook:delivery-abc-123' }),
    );
  });

  it('throws UnauthorizedError for invalid signature', async () => {
    const headers = { ...BASE_HEADERS, signature: 'sha256=badhash00000000000000000000000000000000000000000000000000000000' };
    await expect(ingestWebhookEvent(PAYLOAD_BUF, headers, SECRET, 'req-002')).rejects.toThrow(
      UnauthorizedError,
    );
    expect(mocks.mockCreate).not.toHaveBeenCalled();
    expect(mocks.mockQueueAdd).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedError when signature is missing', async () => {
    const headers = { ...BASE_HEADERS, signature: undefined };
    await expect(ingestWebhookEvent(PAYLOAD_BUF, headers, SECRET, 'req-003')).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('returns deduplicated=true when delivery ID already exists', async () => {
    mocks.mockFindByDeliveryId.mockResolvedValue({ id: 'existing-event-id' });

    const result = await ingestWebhookEvent(PAYLOAD_BUF, BASE_HEADERS, SECRET, 'req-004');

    expect(result.deduplicated).toBe(true);
    expect(result.eventId).toBe('existing-event-id');
    expect(mocks.mockCreate).not.toHaveBeenCalled();
    expect(mocks.mockQueueAdd).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedError when deliveryId header is missing', async () => {
    const headers = { ...BASE_HEADERS, deliveryId: undefined };
    await expect(ingestWebhookEvent(PAYLOAD_BUF, headers, SECRET, 'req-005')).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('throws UnauthorizedError when eventType header is missing', async () => {
    const headers = { ...BASE_HEADERS, eventType: undefined };
    await expect(ingestWebhookEvent(PAYLOAD_BUF, headers, SECRET, 'req-006')).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('throws ConflictError for a non-JSON body', async () => {
    const badBody = Buffer.from('not-valid-json!!');
    const { ConflictError } = await import('../../../src/utils/errors.js');
    const headers = {
      signature: makeSignature(badBody),
      deliveryId: 'delivery-badjson-001',
      eventType: 'pull_request',
    };
    await expect(ingestWebhookEvent(badBody, headers, SECRET, 'req-007')).rejects.toThrow(
      ConflictError,
    );
  });
});
