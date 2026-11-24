import mongoose from 'mongoose';

export const DEPARTMENTS = ['hematology', 'biochemistry', 'special_chemistry', 'microbiology', 'serology', 'other'];
export const TEMPLATE_TYPES = ['numeric', 'culture', 'descriptive'];

const parameterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    unit: { type: String, trim: true },
    refLow: { type: Number },
    refHigh: { type: Number },
    refText: { type: String, trim: true },
        refLowMale: { type: Number },
    refHighMale: { type: Number },
    refLowFemale: { type: Number },
    refHighFemale: { type: Number },
  },
  { _id: false }
);

const testCatalogSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, enum: DEPARTMENTS, required: true },
    specimenType: { type: String, required: true, trim: true },
    templateType: { type: String, enum: TEMPLATE_TYPES, required: true },
    parameters: { type: [parameterSchema], default: [] },
        allowedValues: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('TestCatalog', testCatalogSchema);
