// A patient's age is typed in years, months or days when they are registered.
// For ranges and reports we use the age on the order date: the typed age plus the
// time since registration, so a baby who comes back weeks later gets the right range.
export const AGE_UNITS = ['years', 'months', 'days'];

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_MONTH = 30.4375;
const DAYS_PER_YEAR = 365.25;

const daysSinceRegistered = (patient, at) => {
  if (!patient?.createdAt || !at) return 0;
  const d = (new Date(at) - new Date(patient.createdAt)) / DAY_MS;
  return d > 0 ? d : 0;
};

// Age in days on a date. null when it is not known closely enough: an older record
// saved as "0 years" could be a newborn or an 11-month-old.
export const ageInDays = (patient, at) => {
  const n = Number(patient?.age);
  if (!Number.isFinite(n)) return null;
  const unit = patient.ageUnit || 'years';
  if (unit === 'years' && n === 0) return null;
  const base = unit === 'days' ? n : unit === 'months' ? n * DAYS_PER_MONTH : n * DAYS_PER_YEAR;
  return base + daysSinceRegistered(patient, at);
};

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The age as printed: "30" for years (as before), "12 days" or "5 months" for babies
export const ageText = (patient, at) => {
  const n = Number(patient?.age);
  const unit = patient?.ageUnit || 'years';
  const extra = daysSinceRegistered(patient, at);
  if (unit === 'years') return String(Math.floor(n + extra / DAYS_PER_YEAR));
  const days = ageInDays(patient, at);
  if (unit === 'days' && days < 60) return plural(Math.floor(days), 'day');
  const months = Math.floor(days / DAYS_PER_MONTH);
  if (months < 24) return plural(months, 'month');
  return String(Math.floor(days / DAYS_PER_YEAR));
};
