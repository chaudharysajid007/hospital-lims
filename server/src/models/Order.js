import mongoose from 'mongoose';

export const PRIORITIES = ['routine', 'urgent'];

const orderSchema = new mongoose.Schema(
  {
    orderId: { type: String, unique: true, index: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    priority: { type: String, enum: PRIORITIES, default: 'routine' },
    referringDoctor: { type: String, trim: true },
    clinicalNotes: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

orderSchema.pre('validate', async function () {
  if (this.orderId) return;
  const count = await mongoose.model('Order').countDocuments();
  this.orderId = `ORD-${String(count + 1).padStart(6, '0')}`;
});

export default mongoose.model('Order', orderSchema);
