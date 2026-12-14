// Round 2 of the bigger test menu: tests that mix numbers, picks from a list and
// short text in one test (the "mixed" type). Urine routine, stool routine and
// semen analysis. Ranges are textbook adult values (semen: WHO 2021 lower limits).
// Your lab's pathologist should check them against your own methods before real use.
//
// Run from the server folder:
//   node src/seedRound2.js            adds the tests that are missing, leaves the rest alone
//   node src/seedRound2.js --update   also rewrites the fields of these tests to match this file
// It writes to the database in MONGO_URI in server/.env.
import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';
import OrderTest from './models/OrderTest.js';
import Result from './models/Result.js';
import './models/Order.js';

// A number with a normal range. null = no limit on that side.
const number = (section, name, unit, refLow, refHigh) => {
  const f = { section, name, kind: 'number', unit };
  if (refLow !== null) f.refLow = refLow;
  if (refHigh !== null) f.refHigh = refHigh;
  return f;
};

// A pick from a list. Picks not in "normal" show as ABNORMAL.
// An empty normal list means no flag at all. refText replaces the reference shown.
const choice = (section, name, options, normal, unit, refText) => {
  const f = { section, name, kind: 'choice', options, normal };
  if (unit) f.unit = unit;
  if (refText) f.refText = refText;
  return f;
};

// Free text, up to 200 characters
const text = (section, name) => ({ section, name, kind: 'text' });

const NIL_PLUS = ['Nil', 'Trace', '+', '++', '+++', '++++'];
// Cells per high power field. No choice crosses a cut-off used below
// (Nil, 2 or 5), so every pick is clearly normal or clearly ABNORMAL.
const HPF = ['Nil', '1-2', '3-5', '6-10', '10-15', '15-20', '20-30', '30-50', 'Numerous'];
const AMOUNT = ['Nil', 'Few', 'Moderate', 'Many'];

const tests = [
  {
    code: 'URINE-RE',
    name: 'Urine Routine Examination',
    department: 'other',
    specimenType: 'Urine',
    fields: [
      choice('Physical', 'Colour', ['Pale yellow', 'Yellow', 'Straw', 'Dark yellow', 'Amber', 'Red', 'Brown', 'Colourless', 'Other'], ['Pale yellow', 'Yellow', 'Straw']),
      choice('Physical', 'Appearance', ['Clear', 'Slightly turbid', 'Turbid', 'Cloudy'], ['Clear']),
      number('Physical', 'Specific Gravity', '', 1.005, 1.03),
      number('Chemical', 'pH', '', 4.5, 8.0),
      choice('Chemical', 'Protein (Albumin)', NIL_PLUS, ['Nil']),
      choice('Chemical', 'Glucose (Sugar)', NIL_PLUS, ['Nil']),
      choice('Chemical', 'Ketones', ['Nil', 'Trace', '+', '++', '+++'], ['Nil']),
      choice('Chemical', 'Bilirubin', ['Nil', '+', '++', '+++'], ['Nil']),
      choice('Chemical', 'Urobilinogen', ['Normal', 'Increased'], ['Normal']),
      choice('Chemical', 'Blood', ['Nil', 'Trace', '+', '++', '+++'], ['Nil']),
      choice('Chemical', 'Nitrite', ['Negative', 'Positive'], ['Negative']),
      choice('Chemical', 'Leukocyte Esterase', ['Nil', 'Trace', '+', '++', '+++'], ['Nil']),
      choice('Microscopic', 'Pus Cells', HPF, ['Nil', '1-2', '3-5'], '/HPF', '0-5'),
      choice('Microscopic', 'Red Blood Cells', HPF, ['Nil', '1-2'], '/HPF', '0-2'),
      choice('Microscopic', 'Epithelial Cells', AMOUNT, ['Nil', 'Few']),
      choice('Microscopic', 'Casts', ['Nil', 'Hyaline casts', 'Granular casts', 'RBC casts', 'WBC casts'], ['Nil']),
      choice('Microscopic', 'Crystals', ['Nil', 'Calcium oxalate', 'Uric acid', 'Amorphous urates', 'Amorphous phosphates', 'Triple phosphate'], []),
      choice('Microscopic', 'Bacteria', AMOUNT, ['Nil', 'Few']),
      choice('Microscopic', 'Yeast Cells', ['Nil', 'Seen'], ['Nil']),
      choice('Microscopic', 'Mucus', AMOUNT, []),
      text('Microscopic', 'Other Findings'),
    ],
  },
  {
    code: 'STOOL-RE',
    name: 'Stool Routine Examination',
    department: 'other',
    specimenType: 'Stool',
    fields: [
      choice('Physical', 'Colour', ['Brown', 'Yellow', 'Green', 'Black', 'Red', 'Clay coloured', 'Other'], ['Brown', 'Yellow']),
      choice('Physical', 'Consistency', ['Formed', 'Semi-formed', 'Soft', 'Loose', 'Watery', 'Hard'], ['Formed', 'Semi-formed', 'Soft']),
      choice('Physical', 'Mucus', ['Nil', 'Present'], ['Nil']),
      choice('Physical', 'Visible Blood', ['Nil', 'Present'], ['Nil']),
      choice('Chemical', 'Occult Blood', ['Negative', 'Positive'], ['Negative']),
      choice('Chemical', 'Reaction', ['Acidic', 'Neutral', 'Alkaline'], []),
      choice('Microscopic', 'Pus Cells', HPF, ['Nil', '1-2'], '/HPF', '0-2'),
      choice('Microscopic', 'Red Blood Cells', HPF, ['Nil'], '/HPF', 'Nil'),
      choice('Microscopic', 'Ova', ['Not seen', 'Ascaris lumbricoides', 'Hookworm', 'Trichuris trichiura', 'Hymenolepis nana', 'Taenia species', 'Enterobius vermicularis', 'Other'], ['Not seen']),
      choice('Microscopic', 'Cysts', ['Not seen', 'Entamoeba histolytica', 'Giardia lamblia', 'Entamoeba coli', 'Other'], ['Not seen']),
      choice('Microscopic', 'Trophozoites', ['Not seen', 'Entamoeba histolytica', 'Giardia lamblia', 'Other'], ['Not seen']),
      choice('Microscopic', 'Yeast Cells', ['Nil', 'Seen'], ['Nil']),
      choice('Microscopic', 'Fat Globules', AMOUNT, ['Nil', 'Few']),
      text('Microscopic', 'Other Findings'),
    ],
  },
  {
    code: 'SEMEN',
    name: 'Semen Analysis',
    department: 'other',
    specimenType: 'Semen',
    fields: [
      number('Physical', 'Abstinence', 'days', 2, 7),
      number('Physical', 'Volume', 'mL', 1.4, null),
      choice('Physical', 'Colour', ['Greyish white', 'White', 'Yellow', 'Red or brown', 'Other'], ['Greyish white', 'White']),
      number('Physical', 'Liquefaction Time', 'min', null, 60),
      choice('Physical', 'Viscosity', ['Normal', 'Increased'], ['Normal']),
      number('Physical', 'pH', '', 7.2, null),
      number('Microscopic', 'Sperm Concentration', 'million/mL', 16, null),
      number('Microscopic', 'Total Sperm Count', 'million', 39, null),
      number('Microscopic', 'Total Motility (PR + NP)', '%', 42, null),
      number('Microscopic', 'Progressive Motility (PR)', '%', 30, null),
      number('Microscopic', 'Non-progressive Motility (NP)', '%', null, null),
      number('Microscopic', 'Immotile', '%', null, null),
      number('Microscopic', 'Normal Forms', '%', 4, null),
      number('Microscopic', 'Vitality (Live Sperm)', '%', 54, null),
      choice('Microscopic', 'Pus Cells', HPF, ['Nil', '1-2', '3-5'], '/HPF', '0-5'),
      choice('Microscopic', 'Red Blood Cells', HPF, ['Nil'], '/HPF', 'Nil'),
      choice('Microscopic', 'Agglutination', ['Nil', 'Present'], ['Nil']),
      text('Microscopic', 'Other Findings'),
    ],
  },
];

const update = process.argv.includes('--update');

await mongoose.connect(process.env.MONGO_URI);

let added = 0;
let updated = 0;
let kept = 0;
for (const t of tests) {
  const test = { ...t, templateType: 'mixed' };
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
  if (existing.templateType !== 'mixed') {
    console.log(`${test.code}: SKIPPED, it is a ${existing.templateType} test in the database`);
    kept++;
    continue;
  }
  existing.fields = test.fields;
  await existing.save();
  updated++;
}

console.log(`Round 2: ${added} added, ${updated} updated, ${kept} already there and left alone`);
console.log('Tests in catalog:', await TestCatalog.countDocuments());

// Results that still hold a pick this file no longer offers (like Pus Cells 4-6).
// Nothing is changed here. Finalized results keep what they were finalized with.
// An open draft shows the old pick in red, and has to be picked again before it can be finalized.
const open = [];
let finalOld = 0;
for (const t of tests) {
  const catalog = await TestCatalog.findOne({ code: t.code, templateType: 'mixed' });
  if (!catalog) continue;
  const offered = new Map(catalog.fields.filter((f) => f.kind === 'choice').map((f) => [f.name, f.options]));
  const ots = await OrderTest.find({ test: catalog._id }).select('_id order').populate('order', 'orderId');
  const orderOf = new Map(ots.map((o) => [String(o._id), o.order?.orderId]));
  const results = await Result.find({ orderTest: { $in: ots.map((o) => o._id) } }).select('orderTest status mixedValues');
  for (const r of results) {
    const old = (r.mixedValues || []).filter((v) => offered.has(v.name) && !offered.get(v.name).includes(v.value));
    if (old.length === 0) continue;
    if (r.status === 'final') {
      finalOld++;
      continue;
    }
    open.push(`${orderOf.get(String(r.orderTest)) || '?'} ${t.code}: ${old.map((v) => `${v.name} ${v.value}`).join(', ')}`);
  }
}
if (finalOld > 0) console.log(`${finalOld} finalized result(s) use an old pick. They stay as they are.`);
if (open.length > 0) {
  console.log(`${open.length} open result(s) use an old pick. Pick again before finalizing:`);
  for (const line of open) console.log(`  ${line}`);
}

await mongoose.disconnect();
