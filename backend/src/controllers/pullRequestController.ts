import type { Request, Response } from 'express';
import { PullRequestRepository } from '../repositories/pullRequestRepository.js';
import { pool } from '../config/database.js';
import { parseQuery, prListSchema } from '../types/api.js';

const prRepo = new PullRequestRepository(pool);

export async function listPullRequests(req: Request, res: Response): Promise<void> {
  const repoId = req.params['repoId'] as string;
  const query = parseQuery(prListSchema, req.query);
  const limit = query.limit ?? 20;
  const offset = query.offset ?? 0;

  const filters: Parameters<typeof prRepo.listByRepo>[1] = { limit, offset };
  if (query.state !== undefined) filters.state = query.state;
  if (query.authorId !== undefined) filters.authorId = query.authorId;

  const result = await prRepo.listByRepo(repoId, filters);

  res.json({ data: result.rows, meta: { total: result.total, limit, offset } });
}
