import { Router } from 'express';
import type { Request, Response } from 'express';
import { pool } from '../config/database.js';
import { register } from '../observability/metrics.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const router = Router();

router.get(
  '/health',
  asyncHandler(async (_req: Request, res: Response) => {
    let dbStatus = 'connected';
    try {
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
    } catch {
      dbStatus = 'disconnected';
    }

    const status = dbStatus === 'connected' ? 'ok' : 'degraded';
    res.status(status === 'ok' ? 200 : 503).json({
      status,
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      services: { db: dbStatus },
    });
  }),
);

router.get('/metrics', async (_req: Request, res: Response) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

export { router as healthRouter };
