// "30" for years (as before), "12 days" or "1 month" for a baby
export const ageLabel = (p) => {
  if (!p.ageUnit || p.ageUnit === 'years') return String(p.age);
  const unit = p.age === 1 ? p.ageUnit.slice(0, -1) : p.ageUnit;
  return `${p.age} ${unit}`;
};
