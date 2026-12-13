// Critical (panic) limits. A result below "low" or above "high" is shown as
// CRITICAL LOW or CRITICAL HIGH on the result screen and on the report,
// so the doctor can be told at once.
//
// These are common textbook values. Your lab's pathologist should check them.
// To change one: edit the number here, then commit and push.
// Only results saved after the change use the new number. Old reports stay as they were.
//
// - Leave out low or high if a test has no critical limit on that side.
// - "name" must match the parameter name in the test catalog exactly.
// - "unit" must match the catalog unit too, so a limit is never used on a
//   result in a different unit. In units, µ is the micro sign (the u in /uL).
// - A value equal to the limit is not critical. 2.8 is fine, 2.7 is critical.
export const CRITICAL_LIMITS = [
  // Electrolytes and minerals
  { name: 'Potassium (K+)', unit: 'mmol/L', low: 2.8, high: 6.2 },
  { name: 'Sodium (Na+)', unit: 'mmol/L', low: 120, high: 160 },
  { name: 'Chloride (Cl-)', unit: 'mmol/L', low: 80, high: 120 },
  { name: 'Bicarbonate (HCO3)', unit: 'mmol/L', low: 10, high: 40 },
  { name: 'Bicarbonate (HCO3-)', unit: 'mmol/L', low: 10, high: 40 },
  { name: 'Calcium', unit: 'mg/dL', low: 6.0, high: 13.0 },
  { name: 'Calcium (Total)', unit: 'mg/dL', low: 6.0, high: 13.0 },
  { name: 'Phosphorus', unit: 'mg/dL', low: 1.0 },
  { name: 'Magnesium', unit: 'mg/dL', low: 1.0, high: 4.9 },

  // Blood sugar
  { name: 'Glucose (Fasting)', unit: 'mg/dL', low: 40, high: 450 },
  { name: 'Glucose (Random)', unit: 'mg/dL', low: 40, high: 450 },
  { name: 'Glucose (2 hr after meal)', unit: 'mg/dL', low: 40, high: 450 },

  // Coagulation
  { name: 'INR', unit: '', high: 5.0 },
  { name: 'APTT (Patient)', unit: 'sec', high: 100 },
  { name: 'Fibrinogen', unit: 'mg/dL', low: 100 },

  // Blood count
  { name: 'Hemoglobin (Hb)', unit: 'g/dL', low: 7.0, high: 20.0 },
  { name: 'Hematocrit (HCT/PCV)', unit: '%', low: 20, high: 60 },
  { name: 'Total Leukocyte Count (TLC)', unit: '/µL', low: 2000, high: 30000 },
  { name: 'Platelet Count', unit: '/µL', low: 20000, high: 1000000 },
];
