import OrderTest from '../models/OrderTest.js';

// Sends every test a person has open (in progress) back to the queue, so another technician can take it.
// Used when a user is blocked, removed from the Users screen, or deleted with the delete script.
// Returns how many tests went back.
export const releaseOpenTests = async (userId, byId, at, reason) => {
  const r = await OrderTest.updateMany(
    { status: 'in_progress', startedBy: userId },
    {
      $set: { status: 'received' },
      $unset: { startedBy: 1, startedAt: 1 },
      $push: { workHistory: { action: 'released', from: userId, by: byId, at, reason } },
    }
  );
  return r.modifiedCount;
};
