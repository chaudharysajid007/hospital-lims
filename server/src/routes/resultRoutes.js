import { Router } from 'express';
import {
  saveNumericDraft,
  saveCultureDraft,
  saveDescriptiveDraft,
  finalizeResult,
  reopenResult,
} from '../controllers/resultController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.put('/:orderTestId/draft', authorize('technician', 'admin', 'super_admin'), saveNumericDraft);
router.put('/:orderTestId/culture-draft', authorize('technician', 'admin', 'super_admin'), saveCultureDraft);
router.put('/:orderTestId/descriptive-draft', authorize('technician', 'admin', 'super_admin'), saveDescriptiveDraft);
router.post('/:orderTestId/finalize', authorize('technician', 'admin', 'super_admin'), finalizeResult);
router.post('/:orderTestId/reopen', authorize('admin', 'super_admin'), reopenResult);

export default router;