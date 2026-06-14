import { Router } from 'express';
import { listPullRequests } from '../controllers/pullRequestController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/api/v1/repos/:repoId/prs', requireAuth, asyncHandler(listPullRequests));

export { router as pullRequestsRouter };
