import { Router } from 'express';
import { createUser, listUsers } from '../controllers/userController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('super_admin'));

router.post('/', createUser);
router.get('/', listUsers);

export default router;
