import User from '../models/User.js';
import OrderTest from '../models/OrderTest.js';

// If the owner was blocked while we were giving a test to them, put it back in the queue.
// Atomic: touches the test only if it is still open by that owner, so it is released once.
export const releaseIfBlocked = async (otId, ownerId, byId, at) => {
  if (!ownerId) return;
  const owner = await User.findById(ownerId).select('isActive deletedAt');
  if (owner?.isActive && !owner.deletedAt) return;
  await OrderTest.updateOne(
    { _id: otId, status: 'in_progress', startedBy: ownerId },
    {
      $set: { status: 'received' },
      $unset: { startedBy: 1, startedAt: 1 },
      $push: { workHistory: { action: 'released', from: ownerId, by: byId, at, reason: 'Technician blocked' } },
    }
  );
};

// After a reject or amend, a test goes back to the technician who did it.
// If that person is blocked, it goes back to the queue for anyone to pick up.
export const giveBack = async (ot, ownerId, byId, at) => {
  const owner = ownerId ? await User.findById(ownerId).select('isActive deletedAt') : null;
  // A blocked or deleted technician never gets the test back
  if (owner?.isActive && !owner.deletedAt) {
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
  const saved = await ot.save();
  if (saved.status === 'in_progress') await releaseIfBlocked(ot._id, owner._id, byId, at);
  return saved;
};
