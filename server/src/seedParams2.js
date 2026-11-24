import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';

const shared = (name, unit, refLow, refHigh) => {
  const p = { name, unit };
  if (refLow !== null) p.refLow = refLow;
  if (refHigh !== null) p.refHigh = refHigh;
  return p;
};

const bySex = (name, unit, mLow, mHigh, fLow, fHigh) => ({
  name,
  unit,
  refLowMale: mLow,
  refHighMale: mHigh,
  refLowFemale: fLow,
  refHighFemale: fHigh,
});

const sets = {
  CRP: [shared('CRP (C-Reactive Protein)', 'mg/L', 0, 5)],
  ESR: [bySex('ESR', 'mm/hr', 0, 15, 0, 20)],
  HBA1C: [shared('HbA1c', '%', 4.0, 5.6)],
  URIC: [bySex('Uric Acid', 'mg/dL', 3.5, 7.2, 2.5, 6.0)],
  CREAT: [bySex('Creatinine', 'mg/dL', 0.7, 1.3, 0.5, 1.1)],
  TBIL: [shared('Total Bilirubin', 'mg/dL', 0.2, 1.2)],
  'RA-QUANT': [shared('RA Factor (Quantitative)', 'IU/mL', null, 14)],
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
  console.log(`${code}: ${test.parameters.length} parameter(s)`);
}

await mongoose.disconnect();
