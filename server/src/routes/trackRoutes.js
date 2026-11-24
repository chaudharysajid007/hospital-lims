import { Router } from 'express';
import { trackOrders } from '../controllers/trackController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.get('/', trackOrders);

export default router;
