import { AGE_RANGES } from '../config/ageRanges.js';

const YEAR = 365.25;

// The child range for one catalog parameter and an age in days:
//   null              no child range: use the adult range
//   { band }          the band for this age
//   { unknown: true } the age is not exact enough to pick one (an old "0 years" record)
// Name and unit must both match, as for critical limits.
export const ageRangeFor = (param, ageDays) => {
  const entry = AGE_RANGES.find((x) => x.name === param.name && (x.unit || '') === (param.unit || ''));
  if (!entry) return null;
  const bands = [...entry.bands].sort((a, b) => a.upTo - b.upTo);
  if (ageDays === null || ageDays === undefined) {
    // Under 1 year, months unknown: fine only if one band covers the whole first year
    return bands[0].upTo >= YEAR ? { band: bands[0] } : { unknown: true };
  }
  const band = bands.find((b) => ageDays < b.upTo);
  return band ? { band } : null;
};

export const AGE_NOT_EXACT = 'age under 1 year not exact';
