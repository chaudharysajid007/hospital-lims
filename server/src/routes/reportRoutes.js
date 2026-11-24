import { Router } from 'express';
import {
  createReport,
  getReport,
  approveReport,
  rejectReport,
  downloadReport,
} from '../controllers/reportController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.post('/:orderId', authorize('admin', 'super_admin'), createReport);
router.get('/:orderId', authorize('admin', 'super_admin', 'receptionist'), getReport);
router.post('/:orderId/approve', authorize('super_admin'), approveReport);
router.post('/:orderId/reject', authorize('super_admin'), rejectReport);
router.get('/:orderId/pdf', authorize('admin', 'super_admin', 'receptionist'), downloadReport);

export default router;