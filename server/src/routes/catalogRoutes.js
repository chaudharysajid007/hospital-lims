import { Router } from 'express';
import { listTests, searchOptions } from '../controllers/catalogController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.get('/tests', listTests);
router.get('/options', searchOptions);

export default router;
