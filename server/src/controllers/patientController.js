import { cleanPatient } from '../utils/validate.js';
import { createWithRetry } from '../utils/createWithRetry.js';
import Patient from '../models/Patient.js';
import PatientGuard from '../models/PatientGuard.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The same patient registered again within this time is treated as a double tap
const SAME_PATIENT_MS = 30 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const createPatient = async (req, res, next) => {
  try {
    const v = cleanPatient(req.body);
    if (v.error) return res.status(400).json({ message: v.error });
    const { name, age, ageUnit, gender, phone, address } = v.data;

    // Years keep the old key, so a double tap right after this update is still caught
    const ageKey = ageUnit === 'years' ? age : `${age} ${ageUnit}`;
    const key = [name.toLowerCase(), ageKey, gender, (phone || '').replace(/\D/g, '')].join('|');
    let claim = null;
    for (let i = 0; i < 3 && !claim; i += 1) {
      try {
        claim = await PatientGuard.create({ key, at: new Date() });
      } catch (err) {
        if (err.code !== 11000) throw err;
        const g = await PatientGuard.findOne({ key });
        if (g && Date.now() - g.at < SAME_PATIENT_MS) {
          // Registered a moment ago: wait for that save and return the same patient
          let done = g;
          for (let t = 0; t < 30 && !done?.patientId; t += 1) {
            await sleep(100);
            done = await PatientGuard.findById(g._id);
          }
          const same = done?.patientId && (await Patient.findOne({ patientId: done.patientId }));
          if (same) return res.status(200).json({ patient: same, duplicate: true });
          return res.status(409).json({ message: 'This patient is being saved right now. Search for them in a moment.' });
        }
        if (g) await PatientGuard.deleteOne({ _id: g._id, at: g.at });
      }
    }
    if (!claim) return res.status(409).json({ message: 'Could not save the patient. Please try again.' });

    let patient;
    try {
      patient = await createWithRetry(Patient, 'patientId', {
        name,
        age,
        ...(ageUnit === 'years' ? {} : { ageUnit }),
        gender,
        phone,
        address,
        createdBy: req.user._id,
      });
    } catch (err) {
      await PatientGuard.deleteOne({ _id: claim._id });
      throw err;
    }
    await PatientGuard.updateOne({ _id: claim._id }, { $set: { patientId: patient.patientId } });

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
