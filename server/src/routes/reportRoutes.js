import { Router } from 'express';
import {
  createReport,
  getReport,
  listReports,
  approveReport,
  rejectReport,
  downloadReport,
} from '../controllers/reportController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.get('/', authorize('super_admin', 'technician', 'receptionist'), listReports);
router.post('/:orderId', authorize('technician'), createReport);
router.get('/:orderId', authorize('super_admin', 'technician', 'receptionist'), getReport);
router.post('/:orderId/approve', authorize('super_admin'), approveReport);
router.post('/:orderId/reject', authorize('super_admin'), rejectReport);
router.get('/:orderId/pdf', authorize('super_admin', 'technician', 'receptionist'), downloadReport);

export default router;