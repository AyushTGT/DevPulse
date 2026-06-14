import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  mockFindByDedupKey: vi.fn(),
  mockLogCreate: vi.fn(),
  mockPrFindById: vi.fn(),
  mockDevFindById: vi.fn(),
  mockRepoFindById: vi.fn(),
  mockSendSlack: vi.fn(),
  mockSendEmail: vi.fn(),
  mockSendWebhook: vi.fn(),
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
vi.mock('../../../src/repositories/notificationRuleRepository.js', () => ({
  NotificationRuleRepository: vi.fn(() => ({
    findActiveByRepo: vi.fn(async () => []),
  })),
}));
vi.mock('../../../src/repositories/notificationLogRepository.js', () => ({
  NotificationLogRepository: vi.fn(() => ({
    findByDedupKey: mocks.mockFindByDedupKey,
    create: mocks.mockLogCreate,
  })),
}));
vi.mock('../../../src/repositories/pullRequestRepository.js', () => ({
  PullRequestRepository: vi.fn(() => ({
    findById: mocks.mockPrFindById,
    findByRepoAndNumber: vi.fn(),
    listByRepo: vi.fn(),
    upsert: vi.fn(),
    updateState: vi.fn(),
    updateHealthScore: vi.fn(),
  })),
}));
vi.mock('../../../src/repositories/developerRepository.js', () => ({
  DeveloperRepository: vi.fn(() => ({
    findById: mocks.mockDevFindById,
    upsert: vi.fn(),
  })),
}));
vi.mock('../../../src/repositories/repositoryRepository.js', () => ({
  RepositoryRepository: vi.fn(() => ({
    findById: mocks.mockRepoFindById,
    upsert: vi.fn(),
  })),
}));
vi.mock('../../../src/services/notificationChannels/slackChannel.js', () => ({
  sendSlackNotification: mocks.mockSendSlack,
  buildSlackPRMessage: vi.fn(() => ({ text: 'test' })),
}));
vi.mock('../../../src/services/notificationChannels/emailChannel.js', () => ({
  sendEmailNotification: mocks.mockSendEmail,
  buildPREmailHTML: vi.fn(() => '<p>test</p>'),
}));
vi.mock('../../../src/services/notificationChannels/webhookChannel.js', () => ({
  sendWebhookNotification: mocks.mockSendWebhook,
}));

import { dispatchNotification } from '../../../src/services/notificationService.js';
import type { NotificationRule } from '../../../src/types/domain.js';

const baseRule: NotificationRule = {
  id: 'rule-001',
  orgId: 'org-001',
  repoId: 'repo-001',
  name: 'PR Merged Alert',
  eventType: 'pr_merged',
  channel: 'slack',
  config: {},
  destination: { webhook_url: 'https://hooks.slack.com/test' },
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockPR = {
  id: 'pr-001',
  repoId: 'repo-001',
  authorId: 'dev-001',
  number: 42,
  title: 'Add feature X',
  state: 'merged',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mockFindByDedupKey.mockResolvedValue(null);
  mocks.mockLogCreate.mockResolvedValue({ id: 'log-001' });
  mocks.mockPrFindById.mockResolvedValue(mockPR);
  mocks.mockDevFindById.mockResolvedValue({ id: 'dev-001', login: 'testuser' });
  mocks.mockRepoFindById.mockResolvedValue({ id: 'repo-001', fullName: 'org/repo' });
  mocks.mockSendSlack.mockResolvedValue({ success: true });
  mocks.mockSendEmail.mockResolvedValue({ success: true });
  mocks.mockSendWebhook.mockResolvedValue({ success: true });
});

describe('dispatchNotification', () => {
  it('dispatches slack notification and logs it as sent', async () => {
    await dispatchNotification(baseRule, 'pull_request', 'pr-001');

    expect(mocks.mockLogCreate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'sent', channel: 'slack' }),
    );
  });

  it('suppresses duplicate notification sent today', async () => {
    mocks.mockFindByDedupKey.mockResolvedValue({ id: 'existing-log' });

    await dispatchNotification(baseRule, 'pull_request', 'pr-001');

    expect(mocks.mockLogCreate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'suppressed' }),
    );
  });

  it('logs failed status when channel returns error', async () => {
    mocks.mockSendSlack.mockResolvedValueOnce({ success: false, error: 'Network error' });

    await dispatchNotification(baseRule, 'pull_request', 'pr-001');

    expect(mocks.mockLogCreate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', errorMessage: 'Network error' }),
    );
  });

  it('does not throw when channel errors — BullMQ retry handles it', async () => {
    mocks.mockSendSlack.mockRejectedValueOnce(new Error('Slack down'));

    await expect(dispatchNotification(baseRule, 'pull_request', 'pr-001')).resolves.not.toThrow();
    expect(mocks.mockLogCreate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed' }),
    );
  });

  it('returns early when PR not found', async () => {
    mocks.mockPrFindById.mockResolvedValue(null);

    await dispatchNotification(baseRule, 'pull_request', 'nonexistent-pr');

    expect(mocks.mockLogCreate).not.toHaveBeenCalled();
  });
});
