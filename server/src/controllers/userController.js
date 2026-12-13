import { EMAIL_RE } from '../utils/validate.js';
import User, { ROLES } from '../models/User.js';
import OrderTest from '../models/OrderTest.js';
import { findOwner } from '../utils/owner.js';

const same = (a, b) => String(a) === String(b);

export const createUser = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: 'name, email, password and role are required' });
    }

    if ([name, email, password, role].some((v) => typeof v !== 'string')) {
      return res.status(400).json({ message: 'Invalid input' });
    }

    if (!ROLES.includes(role)) {
      return res.status(400).json({ message: `role must be one of: ${ROLES.join(', ')}` });
    }

    if (role === 'super_admin') {
      const owner = await findOwner();
      if (owner && !same(owner._id, req.user._id)) {
        return res.status(403).json({ message: 'Only the owner can create a Super Admin' });
      }
    }

    if (name.trim().length < 2 || name.trim().length > 80) {
      return res.status(400).json({ message: 'Name must be 2 to 80 characters' });
    }
    if (!EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }

    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) {
      return res.status(409).json({ message: 'A user with this email already exists' });
    }

    const user = await User.create({ name, email, password, role });

    res.status(201).json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

export const listUsers = async (req, res, next) => {
  try {
    const [users, owner] = await Promise.all([User.find({ deletedAt: { $exists: false } }).sort({ createdAt: -1 }), findOwner()]);
    res.json({
      users: users.map((u) => ({ ...u.toObject(), isOwner: !!owner && same(owner._id, u._id) })),
    });
  } catch (err) {
    next(err);
  }
};

export const setUserActive = async (req, res, next) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive must be true or false' });
    }

    const user = await User.findById(req.params.id);
    // A deleted user is gone for good: it cannot be unblocked or blocked again
    if (!user || user.deletedAt) return res.status(404).json({ message: 'User not found' });

    if (String(user._id) === String(req.user._id)) {
      return res.status(403).json({ message: 'You cannot block your own account' });
    }

    const owner = await findOwner();
    if (owner && same(owner._id, user._id)) {
      return res.status(403).json({ message: 'The owner account cannot be blocked' });
    }
    if (user.role === 'super_admin' && !(owner && same(owner._id, req.user._id))) {
      return res.status(403).json({ message: 'Only the owner can block or unblock a Super Admin' });
    }

    user.isActive = isActive;
    await user.save();

    // A blocked user's open tests go back to the queue, so another technician can take them
    let released = 0;
    if (!isActive) {
      const r = await OrderTest.updateMany(
        { status: 'in_progress', startedBy: user._id },
        {
          $set: { status: 'received' },
          $unset: { startedBy: 1, startedAt: 1 },
          $push: {
            workHistory: { action: 'released', from: user._id, by: req.user._id, at: new Date(), reason: 'Technician blocked' },
          },
        }
      );
      released = r.modifiedCount;
    }

    res.json({ user: { id: user._id, isActive: user.isActive }, released });
  } catch (err) {
    next(err);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { password, currentPassword } = req.body;
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const user = await User.findById(req.params.id).select('+password');
    // A deleted user is gone for good: nobody can give it a new password
    if (!user || user.deletedAt) return res.status(404).json({ message: 'User not found' });

    if (same(user._id, req.user._id)) {
      // Your own password: prove it is you, so a stolen session cannot lock you out
      if (typeof currentPassword !== 'string' || !(await user.matchPassword(currentPassword))) {
        return res.status(403).json({ message: 'Your current password is wrong' });
      }
    } else if (user.role === 'super_admin') {
      const owner = await findOwner();
      if (owner && same(owner._id, user._id)) {
        return res.status(403).json({ message: "Nobody can reset the owner's password" });
      }
      if (!(owner && same(owner._id, req.user._id))) {
        return res.status(403).json({ message: "Only the owner can reset a Super Admin's password" });
      }
    }

    user.password = password;
    await user.save();

    res.json({ message: 'Password changed' });
  } catch (err) {
    next(err);
  }
};

// Owner only. The user disappears from the Users list and can never log in again,
// but the row stays in the database, so old reports and history still show the name.
export const removeUser = async (req, res, next) => {
  try {
    const owner = await findOwner();
    if (!owner || !same(owner._id, req.user._id)) {
      return res.status(403).json({ message: 'Only the owner can remove users' });
    }

    const user = await User.findById(req.params.id);
    if (!user || user.deletedAt) return res.status(404).json({ message: 'User not found' });

    if (same(user._id, req.user._id)) {
      return res.status(403).json({ message: 'You cannot remove your own account' });
    }

    const now = new Date();
    // Atomic: only the first request removes it. The email is changed so it can be used again.
    const removed = await User.findOneAndUpdate(
      { _id: user._id, deletedAt: { $exists: false } },
      {
        $set: {
          isActive: false,
          deletedAt: now,
          deletedEmail: user.email,
          email: `removed-${user._id}@removed.invalid`,
          passwordChangedAt: now,
        },
      },
      { new: true }
    );
    if (!removed) return res.status(409).json({ message: 'This user was just removed' });

    // Open tests of a removed technician go back to the queue
    const r = await OrderTest.updateMany(
      { status: 'in_progress', startedBy: user._id },
      {
        $set: { status: 'received' },
        $unset: { startedBy: 1, startedAt: 1 },
        $push: {
          workHistory: { action: 'released', from: user._id, by: req.user._id, at: now, reason: 'Technician removed' },
        },
      }
    );

    res.json({ removed: true, released: r.modifiedCount });
  } catch (err) {
    next(err);
  }
};
