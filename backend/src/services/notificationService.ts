import { pool } from '../config/database.js';
import { NotificationRuleRepository } from '../repositories/notificationRuleRepository.js';
import { NotificationLogRepository } from '../repositories/notificationLogRepository.js';
import { PullRequestRepository } from '../repositories/pullRequestRepository.js';
import { DeveloperRepository } from '../repositories/developerRepository.js';
import { RepositoryRepository } from '../repositories/repositoryRepository.js';
import { notificationCounter } from '../observability/metrics.js';
import { logger } from '../observability/logger.js';
import { sendSlackNotification, buildSlackPRMessage } from './notificationChannels/slackChannel.js';
import { sendEmailNotification, buildPREmailHTML } from './notificationChannels/emailChannel.js';
import { sendWebhookNotification } from './notificationChannels/webhookChannel.js';
import type { NotificationRule } from '../types/domain.js';

const ruleRepo = new NotificationRuleRepository(pool);
const logRepo = new NotificationLogRepository(pool);
const prRepo = new PullRequestRepository(pool);
const devRepo = new DeveloperRepository(pool);
const repoRepo = new RepositoryRepository(pool);

function buildDedupKey(ruleId: string, entityId: string): string {
  const date = new Date().toISOString().slice(0, 10);
  return `${ruleId}:${entityId}:${date}`;
}

export async function dispatchNotification(
  rule: NotificationRule,
  entityType: 'pull_request' | 'deployment',
  entityId: string,
): Promise<void> {
  const dedupKey = buildDedupKey(rule.id, entityId);

  const existing = await logRepo.findByDedupKey(dedupKey);
  if (existing) {
    logger.debug({ dedupKey, ruleId: rule.id }, 'Notification suppressed — already sent today');
    await logRepo.create({
      ruleId: rule.id,
      entityType,
      entityId,
      channel: rule.channel,
      status: 'suppressed',
      errorMessage: null,
      dedupKey: `${dedupKey}:suppressed:${Date.now()}`,
    });
    notificationCounter.inc({ channel: rule.channel, status: 'suppressed' });
    return;
  }

  let success = false;
  let errorMessage: string | null = null;

  try {
    if (entityType === 'pull_request') {
      const pr = await prRepo.findById(entityId);
      if (!pr) {
        logger.warn({ entityId }, 'PR not found for notification dispatch');
        return;
      }

      const author = await devRepo.findById(pr.authorId);
      const repo = await repoRepo.findById(pr.repoId);
      if (!repo) return;

      const messageData = {
        prTitle: pr.title,
        prNumber: pr.number,
        repoFullName: repo.fullName,
        authorLogin: author?.login ?? 'unknown',
        ruleName: rule.name,
        eventType: rule.eventType,
      };

      if (rule.channel === 'slack') {
        const webhookUrl = (rule.destination as { webhook_url?: string })['webhook_url'];
        if (!webhookUrl) throw new Error('Slack webhook URL not configured');
        const result = await sendSlackNotification(webhookUrl, buildSlackPRMessage(messageData));
        success = result.success;
        errorMessage = result.error ?? null;
      } else if (rule.channel === 'email') {
        const to = (rule.destination as { email?: string })['email'];
        if (!to) throw new Error('Email destination not configured');
        const html = buildPREmailHTML(messageData);
        const result = await sendEmailNotification(to, `${rule.name}: PR #${pr.number}`, html);
        success = result.success;
        errorMessage = result.error ?? null;
      } else if (rule.channel === 'webhook') {
        const webhookUrl = (rule.destination as { url?: string })['url'];
        if (!webhookUrl) throw new Error('Webhook URL not configured');
        const result = await sendWebhookNotification(webhookUrl, { rule: rule.name, entity: messageData });
        success = result.success;
        errorMessage = result.error ?? null;
      }
    }
  } catch (err) {
    success = false;
    errorMessage = err instanceof Error ? err.message : String(err);
    logger.error({ err, ruleId: rule.id, entityId }, 'Notification dispatch threw');
  }

  await logRepo.create({
    ruleId: rule.id,
    entityType,
    entityId,
    channel: rule.channel,
    status: success ? 'sent' : 'failed',
    errorMessage,
    dedupKey,
  });

  notificationCounter.inc({ channel: rule.channel, status: success ? 'sent' : 'failed' });
  logger.info({ ruleId: rule.id, channel: rule.channel, success }, 'Notification dispatched');
}

export async function evaluateAndDispatch(
  repoId: string,
  eventType: string,
  entityId: string,
  entityType: 'pull_request' | 'deployment',
): Promise<void> {
  const rules = await ruleRepo.findActiveByRepo(repoId);
  const matching = rules.filter((r) => r.eventType === eventType);

  await Promise.allSettled(
    matching.map((rule) => dispatchNotification(rule, entityType, entityId)),
  );
}
