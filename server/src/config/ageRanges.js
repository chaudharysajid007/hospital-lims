// Normal ranges for children. A patient younger than the last band of a test uses
// the band for their age instead of the adult range. Older patients use the adult
// range (and the male or female range where the test has one).
//
// These are common textbook values (mostly from pediatric handbooks). Ranges in
// children depend a lot on the method, so your lab's pathologist should check them
// before real use. To change one: edit the number here, then commit and push.
// Only results saved after the change use the new number. Old reports stay as they were.
//
// - "name" and "unit" must match the parameter in the test catalog exactly, as in
//   config/critical.js. In units, the micro sign is written with fromCharCode below.
// - "upTo" is the age the band ends at, not included: days(7) means 0 to 6 days.
// - Leave out low or high if there is no limit on that side.
// - critLow / critHigh replace the critical limit for that band, where the adult
//   critical limit would mark a normal baby as critical.
const days = (n) => n;
const months = (n) => n * 30.4375;
const years = (n) => n * 365.25;
const PER_UL = `/${String.fromCharCode(181)}L`;
const MILLION_PER_UL = `million/${String.fromCharCode(181)}L`;

const band = (upTo, label, low, high, extra = {}) => {
  const b = { upTo, label, ...extra };
  if (low !== null) b.low = low;
  if (high !== null) b.high = high;
  return b;
};

export const AGE_RANGES = [
  // Blood count
  {
    name: 'Hemoglobin (Hb)',
    unit: 'g/dL',
    bands: [
      band(days(7), '0-6 days', 14.5, 22.5, { critHigh: 25 }),
      band(days(14), '7-13 days', 13.5, 21.5, { critHigh: 25 }),
      band(days(30), '14-29 days', 12.5, 20.5, { critHigh: 25 }),
      band(months(2), '1 month', 10.0, 18.0),
      band(months(3), '2 months', 9.0, 14.0),
      band(months(6), '3-5 months', 9.5, 13.5),
      band(years(2), '6-23 months', 10.5, 13.5),
      band(years(6), '2-5 years', 11.5, 13.5),
      band(years(12), '6-11 years', 11.5, 15.5),
    ],
  },
  {
    name: 'Hematocrit (HCT/PCV)',
    unit: '%',
    bands: [
      band(days(7), '0-6 days', 45, 67, { critHigh: 70 }),
      band(days(30), '7-29 days', 42, 66, { critHigh: 70 }),
      band(months(2), '1 month', 31, 55),
      band(months(3), '2 months', 28, 42),
      band(months(6), '3-5 months', 29, 41),
      band(years(2), '6-23 months', 33, 39),
      band(years(6), '2-5 years', 34, 40),
      band(years(12), '6-11 years', 35, 45),
    ],
  },
  {
    name: 'RBC Count',
    unit: MILLION_PER_UL,
    bands: [
      band(days(7), '0-6 days', 4.0, 6.6),
      band(days(30), '7-29 days', 3.9, 6.3),
      band(months(2), '1 month', 3.0, 5.4),
      band(months(3), '2 months', 2.7, 4.9),
      band(months(6), '3-5 months', 3.1, 4.5),
      band(years(2), '6-23 months', 3.7, 5.3),
      band(years(6), '2-5 years', 3.9, 5.3),
      band(years(12), '6-11 years', 4.0, 5.2),
    ],
  },
  {
    name: 'MCV',
    unit: 'fL',
    bands: [
      band(days(7), '0-6 days', 95, 121),
      band(days(30), '7-29 days', 88, 126),
      band(months(2), '1 month', 85, 123),
      band(months(3), '2 months', 77, 115),
      band(months(6), '3-5 months', 74, 108),
      band(years(2), '6-23 months', 70, 86),
      band(years(6), '2-5 years', 75, 87),
      band(years(12), '6-11 years', 77, 95),
      band(years(18), '12-17 years', 78, 98),
    ],
  },
  {
    name: 'Total Leukocyte Count (TLC)',
    unit: PER_UL,
    bands: [
      band(days(7), '0-6 days', 9000, 30000),
      band(days(30), '7-29 days', 5000, 21000),
      band(months(6), '1-5 months', 5000, 19500),
      band(years(2), '6-23 months', 6000, 17500),
      band(years(6), '2-5 years', 5500, 15500),
      band(years(12), '6-11 years', 4500, 13500),
      band(years(18), '12-17 years', 4500, 13000),
    ],
  },
  {
    name: 'Neutrophils',
    unit: '%',
    bands: [
      band(days(7), '0-6 days', 40, 80),
      band(years(4), '7 days-3 years', 20, 50),
      band(years(8), '4-7 years', 30, 65),
    ],
  },
  {
    name: 'Lymphocytes',
    unit: '%',
    bands: [
      band(days(7), '0-6 days', 15, 45),
      band(years(4), '7 days-3 years', 40, 75),
      band(years(8), '4-7 years', 25, 60),
    ],
  },

  // Chemistry
  {
    name: 'ALP',
    unit: 'U/L',
    bands: [
      band(years(1), 'under 1 year', 150, 420),
      band(years(11), '1-10 years', 100, 320),
      band(years(18), '11-17 years', 100, 390),
    ],
  },
  {
    name: 'Creatinine',
    unit: 'mg/dL',
    bands: [
      band(days(30), '0-29 days', 0.3, 1.0),
      band(years(1), '1-11 months', 0.2, 0.4),
      band(years(12), '1-11 years', 0.3, 0.7),
      band(years(18), '12-17 years', 0.5, 1.0),
    ],
  },
  {
    name: 'Phosphorus',
    unit: 'mg/dL',
    bands: [
      band(days(30), '0-29 days', 4.3, 9.3),
      band(years(1), '1-11 months', 4.0, 6.5),
      band(years(4), '1-3 years', 3.8, 6.5),
      band(years(12), '4-11 years', 3.7, 5.6),
      band(years(16), '12-15 years', 2.9, 5.4),
    ],
  },
  // Normal newborn jaundice. From 6 days old the adult range is used again.
  {
    name: 'Total Bilirubin',
    unit: 'mg/dL',
    bands: [
      band(days(1), 'first day', null, 8.7),
      band(days(3), '1-2 days', null, 11.5),
      band(days(6), '3-5 days', null, 12.0),
    ],
  },
  {
    name: 'Indirect Bilirubin',
    unit: 'mg/dL',
    bands: [
      band(days(1), 'first day', null, 8.7),
      band(days(3), '1-2 days', null, 11.5),
      band(days(6), '3-5 days', null, 12.0),
    ],
  },
];
