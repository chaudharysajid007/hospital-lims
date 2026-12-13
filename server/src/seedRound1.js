// Round 1 of the bigger test menu: common tests that fit the numeric and
// descriptive templates. Ranges are textbook adult values. Your lab's
// pathologist should check them against your own kits before real use.
//
// Run from the server folder:
//   node src/seedRound1.js            adds the tests that are missing, leaves the rest alone
//   node src/seedRound1.js --update   also rewrites the ranges and answer lists of
//                                     these tests to match this file
// It writes to the database in MONGO_URI in server/.env.
import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';

// The micro sign, as in /uL. Written as a code so this file stays plain ASCII.
const MICRO = String.fromCharCode(181);

// Numeric parameter with one range for everyone. Use null for "no limit on that side".
const shared = (name, unit, refLow, refHigh) => {
  const p = { name, unit };
  if (refLow !== null) p.refLow = refLow;
  if (refHigh !== null) p.refHigh = refHigh;
  return p;
};

// Numeric parameter with separate male and female ranges. null = no limit.
const bySex = (name, unit, mLow, mHigh, fLow, fHigh) => {
  const p = { name, unit };
  if (mLow !== null) p.refLowMale = mLow;
  if (mHigh !== null) p.refHighMale = mHigh;
  if (fLow !== null) p.refLowFemale = fLow;
  if (fHigh !== null) p.refHighFemale = fHigh;
  return p;
};

const num = (code, name, department, specimenType, parameters) => ({
  code, name, department, specimenType, templateType: 'numeric', parameters,
});
const desc = (code, name, department, specimenType, allowedValues) => ({
  code, name, department, specimenType, templateType: 'descriptive', allowedValues,
});

const SERUM = 'Serum';
const CITRATE = 'Plasma (citrate)';
const FLUORIDE = 'Plasma (fluoride)';
const EDTA = 'Whole blood (EDTA)';

const NEG_POS = ['Negative', 'Positive'];
const NONREACTIVE = ['Non-reactive', 'Reactive'];
const IGM_IGG = ['Negative', 'IgM positive', 'IgG positive', 'IgM and IgG positive'];

const tests = [
  // Blood sugar
  num('FBS', 'Fasting Blood Sugar', 'biochemistry', FLUORIDE, [shared('Glucose (Fasting)', 'mg/dL', 70, 99)]),
  num('RBS', 'Random Blood Sugar', 'biochemistry', FLUORIDE, [shared('Glucose (Random)', 'mg/dL', 70, 140)]),
  num('2HPP', 'Blood Sugar 2 Hours After Meal', 'biochemistry', FLUORIDE, [
    shared('Glucose (2 hr after meal)', 'mg/dL', 70, 140),
  ]),

  // Lipids. LDL and VLDL are entered as the analyser or the calculation gives them.
  num('LIPID', 'Lipid Profile', 'biochemistry', SERUM, [
    shared('Total Cholesterol', 'mg/dL', null, 200),
    shared('Triglycerides', 'mg/dL', null, 150),
    bySex('HDL Cholesterol', 'mg/dL', 40, null, 50, null),
    shared('LDL Cholesterol', 'mg/dL', null, 130),
    shared('VLDL Cholesterol', 'mg/dL', 5, 40),
  ]),

  // Coagulation
  num('PT', 'Prothrombin Time (PT/INR)', 'hematology', CITRATE, [
    shared('PT (Patient)', 'sec', 11, 13.5),
    shared('PT (Control)', 'sec', null, null),
    shared('INR', '', 0.8, 1.2),
  ]),
  num('APTT', 'APTT', 'hematology', CITRATE, [
    shared('APTT (Patient)', 'sec', 25, 35),
    shared('APTT (Control)', 'sec', null, null),
  ]),
  num('FIBR', 'Fibrinogen', 'hematology', CITRATE, [shared('Fibrinogen', 'mg/dL', 200, 400)]),
  num('DDIMER', 'D-Dimer', 'hematology', CITRATE, [shared('D-Dimer', 'mg/L FEU', null, 0.5)]),

  // Vitamins and iron
  num('VITD', 'Vitamin D (25-OH)', 'special_chemistry', SERUM, [shared('25-OH Vitamin D', 'ng/mL', 30, 100)]),
  num('B12', 'Vitamin B12', 'special_chemistry', SERUM, [shared('Vitamin B12', 'pg/mL', 200, 900)]),
  num('FOLATE', 'Folic Acid (Serum)', 'special_chemistry', SERUM, [shared('Folic Acid', 'ng/mL', 3, 17)]),
  num('FERR', 'Ferritin', 'special_chemistry', SERUM, [bySex('Ferritin', 'ng/mL', 24, 336, 11, 307)]),
  num('IRON', 'Iron Profile', 'biochemistry', SERUM, [
    bySex('Serum Iron', `${MICRO}g/dL`, 65, 175, 50, 170),
    shared('TIBC', `${MICRO}g/dL`, 250, 450),
    shared('Transferrin Saturation', '%', 20, 50),
  ]),

  // Heart and muscle. Troponin cut-offs depend on the kit.
  num('TROPI', 'Troponin I', 'biochemistry', SERUM, [shared('Troponin I', 'ng/mL', null, 0.04)]),
  num('CKMB', 'CK-MB', 'biochemistry', SERUM, [shared('CK-MB', 'U/L', null, 25)]),
  num('CPK', 'CPK (Total)', 'biochemistry', SERUM, [bySex('CPK', 'U/L', 39, 308, 26, 192)]),
  num('LDH', 'LDH', 'biochemistry', SERUM, [shared('LDH', 'U/L', 140, 280)]),

  // Pancreas
  num('AMYL', 'Amylase', 'biochemistry', SERUM, [shared('Amylase', 'U/L', 30, 110)]),
  num('LIPASE', 'Lipase', 'biochemistry', SERUM, [shared('Lipase', 'U/L', 13, 60)]),

  // Minerals
  num('CA', 'Serum Calcium', 'biochemistry', SERUM, [shared('Calcium', 'mg/dL', 8.5, 10.5)]),
  num('MG', 'Serum Magnesium', 'biochemistry', SERUM, [shared('Magnesium', 'mg/dL', 1.7, 2.4)]),
  num('PHOS', 'Serum Phosphorus', 'biochemistry', SERUM, [shared('Phosphorus', 'mg/dL', 2.5, 4.5)]),

  // Hormones. Female FSH, LH, progesterone and estradiol depend on the cycle phase,
  // so they have no female range here (the result shows no flag for women).
  num('FSH', 'FSH', 'special_chemistry', SERUM, [bySex('FSH', 'mIU/mL', 1.5, 12.4, null, null)]),
  num('LH', 'LH', 'special_chemistry', SERUM, [bySex('LH', 'mIU/mL', 1.7, 8.6, null, null)]),
  num('PRL', 'Prolactin', 'special_chemistry', SERUM, [bySex('Prolactin', 'ng/mL', 4.0, 15.2, 4.8, 23.3)]),
  num('PROG', 'Progesterone', 'special_chemistry', SERUM, [bySex('Progesterone', 'ng/mL', 0.2, 1.4, null, null)]),
  num('E2', 'Estradiol (E2)', 'special_chemistry', SERUM, [bySex('Estradiol', 'pg/mL', 10, 40, null, null)]),
  num('TESTO', 'Testosterone (Total)', 'special_chemistry', SERUM, [
    bySex('Testosterone', 'ng/dL', 264, 916, 15, 70),
  ]),
  num('CORT', 'Cortisol (Morning)', 'special_chemistry', SERUM, [shared('Cortisol (Morning)', `${MICRO}g/dL`, 6.2, 19.4)]),
  num('INSULIN', 'Insulin (Fasting)', 'special_chemistry', SERUM, [shared('Insulin (Fasting)', `${MICRO}IU/mL`, 2.6, 24.9)]),

  // Tumour markers
  num('PSA', 'PSA (Total)', 'special_chemistry', SERUM, [shared('PSA (Total)', 'ng/mL', null, 4.0)]),
  num('CA125', 'CA-125', 'special_chemistry', SERUM, [shared('CA-125', 'U/mL', null, 35)]),
  num('CEA', 'CEA', 'special_chemistry', SERUM, [shared('CEA', 'ng/mL', null, 5.0)]),
  num('AFP', 'AFP', 'special_chemistry', SERUM, [shared('AFP', 'ng/mL', null, 10)]),
  num('CA199', 'CA 19-9', 'special_chemistry', SERUM, [shared('CA 19-9', 'U/mL', null, 37)]),
  num('CA153', 'CA 15-3', 'special_chemistry', SERUM, [shared('CA 15-3', 'U/mL', null, 30)]),

  // Screening tests with a yes or no answer
  desc('HBSAG', 'HBsAg', 'serology', SERUM, NONREACTIVE),
  desc('HCV', 'Anti-HCV', 'serology', SERUM, NONREACTIVE),
  desc('HIV', 'HIV 1 and 2 Antibodies', 'serology', SERUM, NONREACTIVE),
  desc('VDRL', 'VDRL', 'serology', SERUM, NONREACTIVE),
  desc('HAV-IGM', 'Anti-HAV IgM', 'serology', SERUM, NEG_POS),
  desc('HEV-IGM', 'Anti-HEV IgM', 'serology', SERUM, NEG_POS),
  desc('TYPHIDOT', 'Typhidot', 'serology', SERUM, IGM_IGG),
  desc('DENGUE-NS1', 'Dengue NS1 Antigen', 'serology', SERUM, NEG_POS),
  desc('DENGUE-AB', 'Dengue IgM and IgG', 'serology', SERUM, IGM_IGG),
  desc('MP', 'Malaria Parasite (Smear)', 'hematology', EDTA, [
    'Not seen',
    'P. vivax seen',
    'P. falciparum seen',
    'P. vivax and P. falciparum seen',
  ]),
  desc('UPT', 'Urine Pregnancy Test', 'serology', 'Urine', NEG_POS),
  desc('HPYLORI-AG', 'H. pylori Antigen (Stool)', 'serology', 'Stool', NEG_POS),
];

const update = process.argv.includes('--update');

await mongoose.connect(process.env.MONGO_URI);

let added = 0;
let updated = 0;
let kept = 0;
for (const test of tests) {
  const existing = await TestCatalog.findOne({ code: test.code });
  if (!existing) {
    await TestCatalog.create(test);
    added++;
    continue;
  }
  if (!update) {
    kept++;
    continue;
  }
  if (existing.templateType !== test.templateType) {
    console.log(`${test.code}: SKIPPED, it is a ${existing.templateType} test in the database`);
    kept++;
    continue;
  }
  if (test.templateType === 'numeric') existing.parameters = test.parameters;
  else existing.allowedValues = test.allowedValues;
  await existing.save();
  updated++;
}

console.log(`Round 1: ${added} added, ${updated} updated, ${kept} already there and left alone`);
console.log('Tests in catalog:', await TestCatalog.countDocuments());

await mongoose.disconnect();
