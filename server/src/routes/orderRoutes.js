import { Router } from 'express';
import { createOrder, getOrder } from '../controllers/orderController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.post('/', authorize('receptionist', 'admin', 'super_admin'), createOrder);
router.get('/:orderId', getOrder);

export default router;
