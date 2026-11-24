import { Router } from 'express';
import { getQueue, openTest } from '../controllers/queueController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('technician', 'admin', 'super_admin'));

router.get('/', getQueue);
router.post('/:id/open', openTest);

export default router;
