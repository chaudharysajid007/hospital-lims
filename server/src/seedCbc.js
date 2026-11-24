import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';

const shared = (name, unit, refLow, refHigh) => ({ name, unit, refLow, refHigh });
const bySex = (name, unit, mLow, mHigh, fLow, fHigh) => ({
  name,
  unit,
  refLowMale: mLow,
  refHighMale: mHigh,
  refLowFemale: fLow,
  refHighFemale: fHigh,
});

const parameters = [
  bySex('Hemoglobin (Hb)', 'g/dL', 13.5, 17.5, 12.0, 15.5),
  bySex('RBC Count', 'million/µL', 4.5, 5.9, 4.1, 5.1),
  bySex('Hematocrit (HCT/PCV)', '%', 41, 53, 36, 46),
  shared('MCV', 'fL', 80, 100),
  shared('MCH', 'pg', 27, 33),
  shared('MCHC', 'g/dL', 32, 36),
  shared('RDW-CV', '%', 11.5, 14.5),
  shared('Total Leukocyte Count (TLC)', '/µL', 4000, 11000),
  shared('Neutrophils', '%', 40, 70),
  shared('Lymphocytes', '%', 20, 40),
  shared('Monocytes', '%', 2, 8),
  shared('Eosinophils', '%', 1, 4),
  shared('Basophils', '%', 0, 1),
  shared('Platelet Count', '/µL', 150000, 450000),
  shared('MPV', 'fL', 7.5, 12),
  shared('PDW', 'fL', 9, 17),
  shared('PCT (Plateletcrit)', '%', 0.2, 0.36),
];

await mongoose.connect(process.env.MONGO_URI);

const cbc = await TestCatalog.findOne({ code: 'CBC' });
if (!cbc) {
  console.error('CBC not found. Run seedCatalog.js first.');
  process.exit(1);
}

cbc.parameters = parameters;
await cbc.save();

console.log(`CBC now has ${cbc.parameters.length} parameters`);
await mongoose.disconnect();
