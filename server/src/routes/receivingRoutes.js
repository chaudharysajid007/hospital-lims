import { Router } from 'express';
import { receiveTests } from '../controllers/receivingController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('technician', 'receptionist', 'super_admin'));

router.post('/:orderId', receiveTests);

export default router;
