export const computeOrderStatus = (tests) => {
  if (tests.length === 0) return 'ordered';
  const statuses = tests.map((t) => t.status);

  if (statuses.every((s) => s === 'rejected')) return 'rejected';
  if (statuses.includes('rejected')) return 'partially_rejected';
  if (statuses.every((s) => s === 'completed')) return 'completed';
  if (statuses.some((s) => s === 'in_progress' || s === 'completed')) return 'in_progress';
  if (statuses.every((s) => s === 'received')) return 'received';
  if (statuses.some((s) => s === 'received')) return 'partially_received';
  return 'ordered';
};
