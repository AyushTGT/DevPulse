import type { Request, Response } from 'express';
import { z } from 'zod';
import { NotificationRuleRepository } from '../repositories/notificationRuleRepository.js';
import { NotificationLogRepository } from '../repositories/notificationLogRepository.js';
import { pool } from '../config/database.js';
import { parseQuery, paginationSchema } from '../types/api.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';

const ruleRepo = new NotificationRuleRepository(pool);
const logRepo = new NotificationLogRepository(pool);

const createRuleSchema = z.object({
  repoId: z.string().uuid().nullable().optional(),
  orgId: z.string().uuid(),
  name: z.string().min(1).max(255),
  eventType: z.enum(['pr_stale', 'pr_review_requested', 'pr_approved', 'pr_merged', 'deployment_failed', 'review_overdue']),
  channel: z.enum(['slack', 'email', 'webhook']),
  config: z.record(z.unknown()).default({}),
  destination: z.record(z.unknown()),
});

const updateRuleSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  isActive: z.boolean().optional(),
  config: z.record(z.unknown()).optional(),
  destination: z.record(z.unknown()).optional(),
});

export async function listRules(req: Request, res: Response): Promise<void> {
  const query = parseQuery(paginationSchema, req.query);
  const orgId = req.query['orgId'];
  if (typeof orgId !== 'string') throw new ValidationError('orgId query parameter is required');

  const limit = query.limit ?? 20;
  const offset = query.offset ?? 0;
  const result = await ruleRepo.listByOrg(orgId, limit, offset);
  res.json({ data: result.rows, meta: { total: result.total, limit, offset } });
}

export async function createRule(req: Request, res: Response): Promise<void> {
  const parsed = createRuleSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues.map((i) => i.message).join(', '));
  }

  const rule = await ruleRepo.create({
    repoId: parsed.data.repoId ?? null,
    orgId: parsed.data.orgId,
    name: parsed.data.name,
    eventType: parsed.data.eventType,
    channel: parsed.data.channel,
    config: parsed.data.config,
    destination: parsed.data.destination,
  });

  res.status(201).json({ data: rule });
}

export async function updateRule(req: Request, res: Response): Promise<void> {
  const id = req.params['id'];
  if (!id) throw new ValidationError('Rule ID is required');
  const parsed = updateRuleSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues.map((i) => i.message).join(', '));
  }

  const fields: Parameters<typeof ruleRepo.update>[1] = {};
  if (parsed.data.name !== undefined) fields.name = parsed.data.name;
  if (parsed.data.isActive !== undefined) fields.isActive = parsed.data.isActive;
  if (parsed.data.config !== undefined) fields.config = parsed.data.config;
  if (parsed.data.destination !== undefined) fields.destination = parsed.data.destination;

  const rule = await ruleRepo.update(id, fields);
  if (!rule) throw new NotFoundError('Notification rule');

  res.json({ data: rule });
}

export async function deleteRule(req: Request, res: Response): Promise<void> {
  const id = req.params['id'];
  if (!id) throw new ValidationError('Rule ID is required');
  const existing = await ruleRepo.findById(id);
  if (!existing) throw new NotFoundError('Notification rule');

  await ruleRepo.delete(id);
  res.status(204).end();
}

export async function getNotificationLog(req: Request, res: Response): Promise<void> {
  const limit = Math.min(Number(req.query['limit'] ?? 50), 200);
  const logs = await logRepo.listRecent(limit);
  res.json({ data: logs });
}
