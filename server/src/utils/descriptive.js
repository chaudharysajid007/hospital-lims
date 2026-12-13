// Which answers of a yes/no (descriptive) test are normal.
// A test can list them in normalValues. If it doesn't, the usual "nothing found"
// answers count as normal, and every other answer is shown in red.
// A test with none of these answers (like blood group) gets no flag at all.
export const USUAL_NORMAL = ['Negative', 'Non-reactive', 'Not seen', 'Not detected', 'Absent', 'Nil'];

export const normalValuesOf = (catalog) => {
  if (!catalog) return [];
  if (Array.isArray(catalog.normalValues)) return [...catalog.normalValues];
  return (catalog.allowedValues || []).filter((v) => USUAL_NORMAL.includes(v));
};

export const descriptiveFlagOf = (catalog, value) => {
  const normal = normalValuesOf(catalog);
  if (normal.length === 0) return 'none';
  return normal.includes(value) ? 'normal' : 'abnormal';
};
