import { Router } from 'express';
import {
  createUser,
  listUsers,
  setUserActive,
  changePassword,
  removeUser,
} from '../controllers/userController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('super_admin'));

router.post('/', createUser);
router.get('/', listUsers);
router.patch('/:id/active', setUserActive);
router.post('/:id/password', changePassword);
router.delete('/:id', removeUser);

export default router;