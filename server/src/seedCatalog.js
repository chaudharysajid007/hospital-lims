import 'dotenv/config';
import mongoose from 'mongoose';
import TestCatalog from './models/TestCatalog.js';
import CultureOption from './models/CultureOption.js';

const t = (code, name, department, specimenType, templateType) => ({
  code, name, department, specimenType, templateType,
});

const tests = [
  t('URINE-CS', 'Urine C/S', 'microbiology', 'Urine', 'culture'),
  t('STOOL-CS', 'Stool C/S', 'microbiology', 'Stool', 'culture'),
  t('PUS-CS', 'Pus C/S', 'microbiology', 'Pus', 'culture'),
  t('FLUID-CS', 'Fluid C/S', 'microbiology', 'Body fluid', 'culture'),
  t('BLOOD-CS', 'Blood C/S', 'microbiology', 'Blood', 'culture'),
  t('BAL-CS', 'BAL Bacterial C/S', 'microbiology', 'BAL', 'culture'),

  t('CBC', 'CBC', 'hematology', 'Whole blood (EDTA)', 'numeric'),
  t('ESR', 'ESR', 'hematology', 'Whole blood', 'numeric'),
  t('HBA1C', 'HbA1c', 'hematology', 'Whole blood (EDTA)', 'numeric'),
  t('BGRP', 'Blood Grouping', 'hematology', 'Whole blood (EDTA)', 'descriptive'),

  t('CRP', 'CRP', 'biochemistry', 'Serum', 'numeric'),
  t('LFT', 'LFT', 'biochemistry', 'Serum', 'numeric'),
  t('RFT', 'RFT', 'biochemistry', 'Serum', 'numeric'),
  t('URIC', 'Uric Acid', 'biochemistry', 'Serum', 'numeric'),
  t('CREAT', 'Creatinine', 'biochemistry', 'Serum', 'numeric'),
  t('TBIL', 'Total Bilirubin', 'biochemistry', 'Serum', 'numeric'),
  t('RA-QUANT', 'RA Factor (Quantitative)', 'biochemistry', 'Serum', 'numeric'),

  t('ELEC', 'Serum Electrolytes', 'special_chemistry', 'Serum', 'numeric'),
  t('TSH', 'TSH', 'special_chemistry', 'Serum', 'numeric'),
  t('FT3', 'FT3', 'special_chemistry', 'Serum', 'numeric'),
  t('FT4', 'FT4', 'special_chemistry', 'Serum', 'numeric'),

  t('RA-QUAL', 'RA Factor (Qualitative)', 'serology', 'Serum', 'descriptive'),
];

const antibiotics = [
  'Amoxicillin-Clavulanate', 'Ampicillin', 'Cefixime', 'Cefuroxime', 'Cefotaxime',
  'Ceftriaxone', 'Ceftazidime', 'Cefepime', 'Cefoxitin', 'Ciprofloxacin',
  'Levofloxacin', 'Gentamicin', 'Amikacin', 'Nitrofurantoin',
  'Trimethoprim-Sulfamethoxazole', 'Piperacillin-Tazobactam', 'Meropenem', 'Imipenem',
  'Azithromycin', 'Erythromycin', 'Clindamycin', 'Doxycycline', 'Vancomycin',
  'Linezolid', 'Colistin', 'Tigecycline', 'Fosfomycin', 'Chloramphenicol',
];

const organisms = [
  'No growth', 'Normal flora', 'Escherichia coli', 'Klebsiella pneumoniae',
  'Pseudomonas aeruginosa', 'Proteus mirabilis', 'Enterobacter species',
  'Acinetobacter baumannii', 'Citrobacter species', 'Serratia marcescens',
  'Morganella morganii', 'Staphylococcus aureus', 'MRSA',
  'Coagulase-negative Staphylococcus', 'Enterococcus faecalis',
  'Streptococcus pyogenes', 'Streptococcus pneumoniae', 'Salmonella Typhi',
  'Shigella species', 'Candida albicans',
];

await mongoose.connect(process.env.MONGO_URI);

let added = 0;

for (const test of tests) {
  if (!(await TestCatalog.findOne({ code: test.code }))) {
    await TestCatalog.create(test);
    added++;
  }
}

for (const [kind, names] of [['antibiotic', antibiotics], ['organism', organisms]]) {
  for (const name of names) {
    if (!(await CultureOption.findOne({ kind, name }))) {
      await CultureOption.create({ kind, name });
      added++;
    }
  }
}

console.log(`Added ${added} new records`);
console.log('Tests:', await TestCatalog.countDocuments());
console.log('Antibiotics:', await CultureOption.countDocuments({ kind: 'antibiotic' }));
console.log('Organisms:', await CultureOption.countDocuments({ kind: 'organism' }));

await mongoose.disconnect();
