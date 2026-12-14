const isStr = (v) => typeof v === 'string';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Returns { error } or { data } with cleaned values.
export const cleanPatient = (body) => {
  const b = body || {};
  const name = isStr(b.name) ? b.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 80) {
    return { error: 'Name must be 2 to 80 characters' };
  }

  const ageNum = typeof b.age === 'number' ? b.age : isStr(b.age) && b.age.trim() !== '' ? Number(b.age) : NaN;
  const ageUnit = b.ageUnit === undefined || b.ageUnit === null || b.ageUnit === '' ? 'years' : b.ageUnit;
  if (!['years', 'months', 'days'].includes(ageUnit)) {
    return { error: 'Age unit must be years, months or days' };
  }
  // Normal ranges for babies change week by week, so "0 years" is not enough
  const AGE_LIMIT = { years: [1, 130], months: [1, 59], days: [0, 90] };
  const [minAge, maxAge] = AGE_LIMIT[ageUnit];
  if (ageUnit === 'years' && ageNum === 0) {
    return { error: 'For a baby under 1 year, enter the age in months or days' };
  }
  if (!Number.isInteger(ageNum) || ageNum < minAge || ageNum > maxAge) {
    return { error: `Age in ${ageUnit} must be a whole number from ${minAge} to ${maxAge}` };
  }

  if (!['male', 'female', 'other'].includes(b.gender)) {
    return { error: 'Gender must be male, female or other' };
  }

  let phone;
  if (b.phone !== undefined && b.phone !== null && b.phone !== '') {
    if (!isStr(b.phone) || !/^\+?[0-9][0-9\s-]{6,18}$/.test(b.phone.trim())) {
      return { error: 'Phone must be 7 to 20 digits (spaces, - and a leading + are allowed)' };
    }
    phone = b.phone.trim();
  }

  let address;
  if (b.address !== undefined && b.address !== null && b.address !== '') {
    if (!isStr(b.address) || b.address.trim().length > 200) {
      return { error: 'Address must be text up to 200 characters' };
    }
    address = b.address.trim();
  }

  return { data: { name, age: ageNum, ageUnit, gender: b.gender, phone, address } };
};
