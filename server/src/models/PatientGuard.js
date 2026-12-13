import mongoose from 'mongoose';

// One row per patient registration, keyed on name + age + gender + phone.
// The unique key stops a double tap from creating the same patient twice.
const patientGuardSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  patientId: { type: String },
  at: { type: Date, required: true, expires: 3600 },
});

export default mongoose.model('PatientGuard', patientGuardSchema);
