import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';

const p = (name, unit, refLow, refHigh) => ({ name, unit, refLow, refHigh });

const sets = {
  ELEC: [
    p('Sodium (Na+)', 'mmol/L', 135, 145),
    p('Potassium (K+)', 'mmol/L', 3.5, 5.1),
    p('Chloride (Cl-)', 'mmol/L', 98, 107),
    p('Bicarbonate (HCO3-)', 'mmol/L', 22, 29),
    p('Calcium (Total)', 'mg/dL', 8.5, 10.5),
  ],
  TSH: [p('TSH', 'mIU/L', 0.4, 4.0)],
  FT3: [p('FT3', 'pg/mL', 2.0, 4.4)],
  FT4: [p('FT4', 'ng/dL', 0.8, 1.8)],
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
