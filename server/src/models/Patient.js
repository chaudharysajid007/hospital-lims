import mongoose from 'mongoose';

const patientSchema = new mongoose.Schema(
  {
    patientId: { type: String, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 0, max: 130 },
    gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

patientSchema.pre('validate', async function () {
  if (this.patientId) return;
  const count = await mongoose.model('Patient').countDocuments();
  this.patientId = `PT-${String(count + 1).padStart(6, '0')}`;
});

export default mongoose.model('Patient', patientSchema);
