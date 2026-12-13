import { Router } from 'express';
import {
  getQueue,
  openTest,
  listWorkspace,
  getWorkItem,
  handOverTest,
} from '../controllers/queueController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('technician', 'super_admin'));

router.get('/', getQueue);
router.get('/workspace/list', listWorkspace);
router.get('/:id', getWorkItem);
router.post('/:id/handover', authorize('super_admin'), handOverTest);
router.post('/:id/open', openTest);

export default router;