import { Router } from 'express';
import { saveNumericDraft } from '../controllers/resultController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('technician', 'admin', 'super_admin'));

router.put('/:orderTestId/draft', saveNumericDraft);

export default router;
