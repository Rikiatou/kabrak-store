import { Router } from 'express';
import * as ctrl from './public.controller';
import { getPublicReviews } from '../testimonials/testimonials.controller';

const router = Router();

router.get('/tenant/:slug', ctrl.getTenantBySlug);
router.get('/products/:slug', ctrl.getPublicProducts);
router.get('/manifest/:slug', ctrl.getStorefrontManifest);
router.get('/icon/:slug', ctrl.getStorefrontIcon);
router.get('/order/:token', ctrl.getPublicOrder);
router.get('/testimonials', getPublicReviews);
router.post('/storefront/:slug/order', ctrl.createStorefrontOrder);

export default router;
