import { nextSeq, highestUsed } from '../utils/nextSeq.js';
import mongoose from 'mongoose';

export const REPORT_STATUSES = ['under_validation', 'rejected', 'approved'];

const versionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    // Everything the PDF shows, frozen when this version is made. The PDF is drawn from it on download.
    snapshot: { type: mongoose.Schema.Types.Mixed },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now },
    resultIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Result' }],
  },
  { _id: false }
);

const decisionSchema = new mongoose.Schema(
  {
    action: { type: String, enum: ['approved', 'rejected', 'amended'], required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
    reason: { type: String, trim: true },
    version: { type: Number, required: true },
  },
  { _id: false }
);

const reportSchema = new mongoose.Schema(
  {
    reportId: { type: String, unique: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    status: { type: String, enum: REPORT_STATUSES, default: 'under_validation', index: true },
    versions: { type: [versionSchema], default: [] },
    decisions: { type: [decisionSchema], default: [] },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
        downloads: [
      {
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
        version: { type: Number },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

// Speeds up the status and approved-today counts on the Home page
reportSchema.index({ status: 1, approvedAt: 1 });

reportSchema.pre('validate', async function () {
  if (this.reportId) return;
  const n = await nextSeq('report', () => highestUsed(mongoose.model('Report'), 'reportId'));
  this.reportId = `RPT-${String(n).padStart(6, '0')}`;
});

export default mongoose.model('Report', reportSchema);
