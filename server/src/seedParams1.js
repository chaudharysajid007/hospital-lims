import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';

const shared = (name, unit, refLow, refHigh) => {
  const p = { name, unit };
  if (refLow !== null) p.refLow = refLow;
  if (refHigh !== null) p.refHigh = refHigh;
  return p;
};

const bySex = (name, unit, mLow, mHigh, fLow, fHigh) => {
  const p = { name, unit };
  if (mLow !== null) p.refLowMale = mLow;
  if (mHigh !== null) p.refHighMale = mHigh;
  if (fLow !== null) p.refLowFemale = fLow;
  if (fHigh !== null) p.refHighFemale = fHigh;
  return p;
};

const sets = {
  LFT: [
    bySex('ALT (SGPT)', 'U/L', 1, 45, 1, 35),
    bySex('AST (SGOT)', 'U/L', 10, 40, 10, 35),
    bySex('ALP', 'U/L', 40, 130, 35, 105),
    bySex('GGT', 'U/L', null, 60, null, 40),
    shared('Total Bilirubin', 'mg/dL', 0.2, 1.2),
    shared('Direct Bilirubin', 'mg/dL', 0, 0.3),
    shared('Indirect Bilirubin', 'mg/dL', 0.2, 0.9),
    shared('Total Protein', 'g/dL', 6.0, 8.0),
    shared('Albumin', 'g/dL', 3.5, 5.0),
    shared('Globulin', 'g/dL', 2.0, 3.5),
    shared('A/G Ratio', '', 1.0, 2.2),
  ],
  RFT: [
    shared('Urea', 'mg/dL', 15, 40),
    shared('BUN', 'mg/dL', 7, 20),
    bySex('Creatinine', 'mg/dL', 0.7, 1.3, 0.5, 1.1),
    bySex('Uric Acid', 'mg/dL', 3.5, 7.2, 2.5, 6.0),
    shared('eGFR', 'mL/min/1.73 m²', 90, null),
    shared('Sodium (Na+)', 'mmol/L', 135, 145),
    shared('Potassium (K+)', 'mmol/L', 3.5, 5.0),
    shared('Chloride (Cl-)', 'mmol/L', 98, 106),
    shared('Bicarbonate (HCO3)', 'mmol/L', 22, 29),
    shared('Calcium', 'mg/dL', 8.5, 10.5),
    shared('Phosphorus', 'mg/dL', 2.5, 4.5),
  ],
};

await mongoose.connect(process.env.MONGO_URI);

for (const [code, parameters] of Object.entries(sets)) {
  const test = await TestCatalog.findOne({ code });
  if (!test) {
    console.log(`${code}: NOT FOUND`);
    continue;
  }
  test.parameters = parameters;
  await test.save();
  console.log(`${code}: ${test.parameters.length} parameters`);
}

await mongoose.disconnect();
