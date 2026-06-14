import { Router } from 'express';
import {
  listRules,
  createRule,
  updateRule,
  deleteRule,
  getNotificationLog,
} from '../controllers/notificationController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/api/v1/notifications/rules', requireAuth, asyncHandler(listRules));
router.post('/api/v1/notifications/rules', requireAuth, asyncHandler(createRule));
router.put('/api/v1/notifications/rules/:id', requireAuth, asyncHandler(updateRule));
router.delete('/api/v1/notifications/rules/:id', requireAuth, asyncHandler(deleteRule));
router.get('/api/v1/notifications/log', requireAuth, asyncHandler(getNotificationLog));

export { router as notificationsRouter };
