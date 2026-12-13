import mongoose from 'mongoose';

export const STATUSES = [
  'ordered',
  'received',
  'rejected',
  'in_progress',
  'completed',
];

const orderTestSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    test: { type: mongoose.Schema.Types.ObjectId, ref: 'TestCatalog', required: true },

    testSnapshot: {
      code: { type: String, required: true },
      name: { type: String, required: true },
      department: { type: String, required: true },
      specimenType: { type: String, required: true },
      templateType: { type: String, required: true },
    },

    status: { type: String, enum: STATUSES, default: 'ordered', index: true },

    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    receivedAt: { type: Date },
    rejectionReason: { type: String, trim: true },
        startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    startedAt: { type: Date },
        receivingHistory: [
      {
        action: { type: String, enum: ['received', 'rejected'], required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        at: { type: Date, default: Date.now },
        reason: { type: String, trim: true },
      },
    ],
    // Hand-overs between technicians, and tests put back in the queue
    workHistory: [
      {
        action: { type: String, enum: ['handed_over', 'released'], required: true },
        from: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        to: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        at: { type: Date, default: Date.now },
        reason: { type: String, trim: true },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

orderTestSchema.index({ order: 1, test: 1 }, { unique: true });

export default mongoose.model('OrderTest', orderTestSchema);
