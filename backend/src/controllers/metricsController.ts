import type { Request, Response } from 'express';
import { getRepoMetrics, getRepoCycleTimeStats } from '../services/metricsService.js';

export async function getMetrics(req: Request, res: Response): Promise<void> {
  const { repoId } = req.params as { repoId: string };
  const [metrics, cycleTime] = await Promise.all([
    getRepoMetrics(repoId),
    getRepoCycleTimeStats(repoId),
  ]);

  res.json({ data: { ...metrics, cycleTime } });
}
