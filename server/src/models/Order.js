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

  // Pakistan date (UTC+5)
  const pk = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();
  const year = pk.slice(0, 4);
  const month = pk.slice(5, 7);
  const day = pk.slice(8, 10);
  const prefix = `${year}-${day}${month}-`;

  const count = await mongoose
    .model('Order')
    .countDocuments({ orderId: { $regex: `^${prefix}` } });

  this.orderId = `${prefix}${String(count + 1).padStart(2, '0')}`;
});

export default mongoose.model('Order', orderSchema);