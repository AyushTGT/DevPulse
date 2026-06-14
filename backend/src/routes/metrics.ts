import { Router } from 'express';
import { getMetrics } from '../controllers/metricsController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/api/v1/repos/:repoId/metrics', requireAuth, asyncHandler(getMetrics));

export { router as metricsRouter };
