import { Router } from 'express';
import { getProcessed } from '../controllers/processedController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('technician', 'receptionist', 'admin', 'super_admin'));

router.get('/', getProcessed);

export default router;
