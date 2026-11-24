import { Router } from 'express';
import { createReport, getReport } from '../controllers/reportController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.post('/:orderId', authorize('admin', 'super_admin'), createReport);
router.get('/:orderId', authorize('admin', 'super_admin', 'receptionist'), getReport);

export default router;
