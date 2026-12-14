import { Router } from 'express';
import { getAll, markRead, markAllRead, checkStockAlerts, pushKey, pushSubscribe, pushUnsubscribe } from './notifications.controller';
import { authorize } from '../../middleware/auth';

const router = Router();

router.get('/', getAll);
router.post('/check-stock', authorize('OWNER', 'MANAGER'), checkStockAlerts);
router.get('/push/key', pushKey);
router.post('/push/subscribe', pushSubscribe);
router.post('/push/unsubscribe', pushUnsubscribe);
router.put('/read-all', markAllRead);
router.put('/:id/read', markRead);

export default router;
