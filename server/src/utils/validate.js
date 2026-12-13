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
  if (!Number.isInteger(ageNum) || ageNum < 0 || ageNum > 130) {
    return { error: 'Age must be a whole number from 0 to 130' };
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

  return { data: { name, age: ageNum, gender: b.gender, phone, address } };
};
