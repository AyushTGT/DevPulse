import { Router } from 'express';
import { getStats } from '../controllers/developerController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/api/v1/developers/:developerId/stats', requireAuth, asyncHandler(getStats));

export { router as developersRouter };
