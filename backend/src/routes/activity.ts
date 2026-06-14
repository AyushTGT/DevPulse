import { Router } from 'express';
import { getActivity } from '../controllers/activityController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/api/v1/repos/:repoId/activity', requireAuth, asyncHandler(getActivity));

export { router as activityRouter };
