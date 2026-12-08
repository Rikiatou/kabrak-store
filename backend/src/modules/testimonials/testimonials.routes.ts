import { Router } from 'express';
import { authorize } from '../../middleware/auth';
import { getMyReview, submitReview } from './testimonials.controller';

const router = Router();

router.get('/mine', getMyReview);
router.post('/', authorize('OWNER'), submitReview);

export default router;
