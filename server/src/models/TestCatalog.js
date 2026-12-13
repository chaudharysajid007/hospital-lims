import mongoose from 'mongoose';

export const DEPARTMENTS = ['hematology', 'biochemistry', 'special_chemistry', 'microbiology', 'serology', 'other'];
export const TEMPLATE_TYPES = ['numeric', 'culture', 'descriptive', 'mixed'];
export const FIELD_KINDS = ['number', 'choice', 'text'];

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

// One line of a "mixed" test (like urine routine): a number, a pick from a list, or free text
const fieldSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    section: { type: String, trim: true }, // heading it is printed under, like "Microscopic"
    kind: { type: String, enum: FIELD_KINDS, required: true },
    unit: { type: String, trim: true },
    refLow: { type: Number }, // number fields only
    refHigh: { type: Number },
    options: { type: [String], default: undefined }, // choice fields: the list to pick from
    normal: { type: [String], default: undefined }, // choice fields: picks that are normal; others show ABNORMAL
    refText: { type: String, trim: true }, // reference shown on screen and report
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
    fields: { type: [fieldSchema], default: undefined }, // mixed tests only
    // Yes/no tests: answers that are normal. Not set = Negative, Non-reactive, Not seen and the like
    normalValues: { type: [String], default: undefined },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('TestCatalog', testCatalogSchema);
