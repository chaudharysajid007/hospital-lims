import { Router } from 'express';
import { createPatient, searchPatients, getPatient } from '../controllers/patientController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.post('/', authorize('receptionist', 'admin', 'super_admin'), createPatient);
router.get('/', searchPatients);
router.get('/:patientId', getPatient);

export default router;
