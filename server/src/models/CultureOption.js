import mongoose from 'mongoose';

export const OPTION_KINDS = ['antibiotic', 'organism'];

const cultureOptionSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: OPTION_KINDS, required: true },
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

cultureOptionSchema.index({ kind: 1, name: 1 }, { unique: true });

export default mongoose.model('CultureOption', cultureOptionSchema);
