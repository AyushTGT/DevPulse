import type { Request, Response } from 'express';
import { getDeveloperStats } from '../services/activityService.js';
import { parseQuery, windowSchema } from '../types/api.js';
import { NotFoundError } from '../utils/errors.js';

export async function getStats(req: Request, res: Response): Promise<void> {
  const developerId = req.params['developerId'] as string;
  const query = parseQuery(windowSchema, req.query);
  const window = (query.window ?? '7d') as string;

  const stats = await getDeveloperStats(developerId, window);
  if (!stats) throw new NotFoundError('Developer');

  res.json({ data: stats });
}
