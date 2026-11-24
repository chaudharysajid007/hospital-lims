import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';

const options = {
  BGRP: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  'RA-QUAL': ['Positive', 'Negative'],
};

await mongoose.connect(process.env.MONGO_URI);

for (const [code, allowedValues] of Object.entries(options)) {
  const res = await TestCatalog.updateOne({ code }, { $set: { allowedValues } });
  console.log(`${code}: matched ${res.matchedCount}, set ${allowedValues.length} options`);
}

await mongoose.disconnect();
