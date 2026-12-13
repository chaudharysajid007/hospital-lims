import { nextSeq, highestUsed } from '../utils/nextSeq.js';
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
    // Short lock while one person saves receiving decisions for this order
    receivingLock: { type: { token: String, at: Date }, select: false },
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

  // One counter per day, so the number restarts every day (2026-1312-01, -02, ...)
  const n = await nextSeq(`order-${prefix}`, () =>
    highestUsed(mongoose.model('Order'), 'orderId', { orderId: { $regex: `^${prefix}` } })
  );

  this.orderId = `${prefix}${String(n).padStart(2, '0')}`;
});

export default mongoose.model('Order', orderSchema);