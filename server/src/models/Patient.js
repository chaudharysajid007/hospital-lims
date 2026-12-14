import { nextSeq, highestUsed } from '../utils/nextSeq.js';
import mongoose from 'mongoose';

const patientSchema = new mongoose.Schema(
  {
    patientId: { type: String, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 0, max: 130 },
    // Babies: age typed in months or days. Not set = years (all older records).
    ageUnit: { type: String, enum: ['years', 'months', 'days'] },
    gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

patientSchema.pre('validate', async function () {
  if (this.patientId) return;
  const n = await nextSeq('patient', () => highestUsed(mongoose.model('Patient'), 'patientId'));
  this.patientId = `PT-${String(n).padStart(6, '0')}`;
});

export default mongoose.model('Patient', patientSchema);
