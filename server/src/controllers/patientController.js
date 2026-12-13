import { cleanPatient } from '../utils/validate.js';
import { createWithRetry } from '../utils/createWithRetry.js';
import Patient from '../models/Patient.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createPatient = async (req, res, next) => {
  try {
    const v = cleanPatient(req.body);
    if (v.error) return res.status(400).json({ message: v.error });
    const { name, age, gender, phone, address } = v.data;

    const patient = await createWithRetry(Patient, 'patientId', {
      name,
      age,
      gender,
      phone,
      address,
      createdBy: req.user._id,
    });

    res.status(201).json({ patient });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

export const searchPatients = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    let filter = {};

    if (q) {
      const pattern = new RegExp(escapeRegex(q), 'i');
      filter = { $or: [{ name: pattern }, { patientId: pattern }, { phone: pattern }] };
    }

    const patients = await Patient.find(filter).sort({ createdAt: -1 }).limit(50);
    res.json({ patients });
  } catch (err) {
    next(err);
  }
};

export const getPatient = async (req, res, next) => {
  try {
    const patient = await Patient.findOne({ patientId: req.params.patientId });

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    res.json({ patient });
  } catch (err) {
    next(err);
  }
};
