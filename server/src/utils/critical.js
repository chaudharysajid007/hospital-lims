import { CRITICAL_LIMITS } from '../config/critical.js';

const has = (n) => n !== undefined && n !== null;

// Critical limits for one catalog parameter, or null if it has none.
// Name and unit must both match, so a limit is never used on a different unit.
export const criticalLimits = (param) => {
  const c = CRITICAL_LIMITS.find((x) => x.name === param.name && (x.unit || '') === (param.unit || ''));
  if (!c) return null;
  return { low: has(c.low) ? c.low : undefined, high: has(c.high) ? c.high : undefined };
};

// 'low', 'high', or undefined when the value is not critical
export const criticalOf = (value, low, high) => {
  if (has(low) && value < low) return 'low';
  if (has(high) && value > high) return 'high';
  return undefined;
};
