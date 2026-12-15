import { Router } from 'express';
import { getAll, getOne, create, update, remove, findByBarcode, generateBarcode, assignBarcodes, getLowStock, getExpiring, restock, recordLosses, getLosses, recordProduction, getProductionPlan } from './products.controller';
import { validate } from '../../middleware/validate';
import { authorize, requirePlan } from '../../middleware/auth';
import { createProductSchema, updateProductSchema } from './products.schema';

const router = Router();

router.get('/', getAll);
router.get('/low-stock', getLowStock);
router.get('/expiring', getExpiring);
router.get('/losses', authorize('OWNER', 'MANAGER'), getLosses);
router.post('/losses', authorize('OWNER', 'MANAGER'), recordLosses);
router.get('/production/plan', authorize('OWNER', 'MANAGER'), requirePlan('SHOP', 'BUSINESS'), getProductionPlan);
router.post('/production', authorize('OWNER', 'MANAGER'), recordProduction);
router.get('/barcodes/new', authorize('OWNER', 'MANAGER'), requirePlan('BUSINESS'), generateBarcode);
router.post('/barcodes/assign', authorize('OWNER', 'MANAGER'), requirePlan('BUSINESS'), assignBarcodes);
router.get('/barcode/:code', findByBarcode);
router.get('/:id', getOne);
router.post('/', authorize('OWNER', 'MANAGER'), validate(createProductSchema), create);
router.put('/:id', authorize('OWNER', 'MANAGER'), validate(updateProductSchema), update);
router.post('/:id/restock', authorize('OWNER', 'MANAGER'), restock);
router.delete('/:id', authorize('OWNER', 'MANAGER'), remove);

export default router;
