import User from '../models/User.js';

// After a reject or amend, a test goes back to the technician who did it.
// If that person is blocked, it goes back to the queue for anyone to pick up.
export const giveBack = async (ot, ownerId, byId, at) => {
  const owner = ownerId ? await User.findById(ownerId).select('isActive') : null;
  if (owner?.isActive) {
    ot.status = 'in_progress';
    ot.startedBy = owner._id;
    ot.startedAt = at;
  } else {
    ot.status = 'received';
    ot.startedBy = undefined;
    ot.startedAt = undefined;
    ot.workHistory.push({
      action: 'released',
      from: ownerId,
      by: byId,
      at,
      reason: 'The technician who did this test is blocked',
    });
  }
  return ot.save();
};
