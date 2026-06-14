import type { Request, Response } from 'express';
import { getRepoActivity, getDeveloperStats } from '../services/activityService.js';
import { parseQuery, windowSchema } from '../types/api.js';
import { NotFoundError } from '../utils/errors.js';

export async function getActivity(req: Request, res: Response): Promise<void> {
  const repoId = req.params['repoId'] as string;
  const query = parseQuery(windowSchema, req.query);
  const window = (query.window ?? '7d') as string;

  const activity = await getRepoActivity(repoId, window);
  res.json({ data: activity });
}

export async function getDeveloperStatsHandler(req: Request, res: Response): Promise<void> {
  const developerId = req.params['developerId'] as string;
  const query = parseQuery(windowSchema, req.query);
  const window = (query.window ?? '7d') as string;

  const stats = await getDeveloperStats(developerId, window);
  if (!stats) throw new NotFoundError('Developer');

  res.json({ data: stats });
}
