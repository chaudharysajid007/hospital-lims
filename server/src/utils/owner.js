import User from '../models/User.js';

// The owner is the first Super Admin ever created (the one made with seed.js).
// Only the owner can block, unblock or reset other Super Admins, or create new ones,
// and nobody can block or reset the owner.
export const findOwner = () =>
  User.findOne({ role: 'super_admin' }).sort({ createdAt: 1, _id: 1 });
