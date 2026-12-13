import mongoose from 'mongoose';

export const RESULT_STATUSES = ['draft', 'final'];
export const FLAGS = ['low', 'high', 'normal', 'none'];
export const INTERPRETATIONS = ['S', 'I', 'R'];

const numericValueSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    unit: { type: String },
    value: { type: Number, required: true },
    refLow: { type: Number },
    refHigh: { type: Number },
    refNote: { type: String },
    flag: { type: String, enum: FLAGS, default: 'none' },
    // Critical limits used when this value was saved, and whether the value is past them
    critLow: { type: Number },
    critHigh: { type: Number },
    critical: { type: String, enum: ['low', 'high'] },
  },
  { _id: false }
);

const antibioticSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    interpretation: { type: String, enum: INTERPRETATIONS, required: true },
  },
  { _id: false }
);

const historySchema = new mongoose.Schema(
  {
    action: { type: String, enum: ['saved', 'finalized', 'reopened'], required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
    reason: { type: String, trim: true },
  },
  { _id: false }
);

const resultSchema = new mongoose.Schema(
  {
    orderTest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OrderTest',
      required: true,
      unique: true,
    },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },

    testSnapshot: {
      code: { type: String, required: true },
      name: { type: String, required: true },
      templateType: { type: String, required: true },
    },

    status: { type: String, enum: RESULT_STATUSES, default: 'draft', index: true },

    numericValues: { type: [numericValueSchema], default: undefined },
    // Parameters left empty on a confirmed partial finalize. pos = how many entered values come before it
    notDone: {
      type: [new mongoose.Schema({ name: String, unit: String, pos: Number }, { _id: false })],
      default: undefined,
    },

    culture: {
      organism: { type: String, trim: true },
      antibiotics: { type: [antibioticSchema], default: undefined },
    },

    descriptiveValue: { type: String, trim: true },
    comment: { type: String, trim: true },

    enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    finalizedAt: { type: Date },

    history: { type: [historySchema], default: [] },
  },
  // Every save checks and bumps __v, so two people saving at once can't overwrite each other
  { timestamps: true, optimisticConcurrency: true }
);

export default mongoose.model('Result', resultSchema);
