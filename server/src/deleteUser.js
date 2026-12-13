// Permanently deletes one user account.
//   node src/deleteUser.js <email>                  -> only shows what would happen (nothing is deleted)
//   node src/deleteUser.js <email> --yes            -> deletes the account (only if it never did any work)
//   node src/deleteUser.js <email> --yes --force    -> deletes it even if old records mention it
//                                                     (old history will show a blank name for that person)
// The owner (first Super Admin) and the last Super Admin can never be deleted.
import 'dotenv/config';
import mongoose from 'mongoose';
import User from './models/User.js';
import Patient from './models/Patient.js';
import Order from './models/Order.js';
import OrderTest from './models/OrderTest.js';
import Result from './models/Result.js';
import Report from './models/Report.js';
import { findOwner } from './utils/owner.js';
import { releaseOpenTests } from './utils/releaseTests.js';

const args = process.argv.slice(2);
const email = (args.find((a) => !a.startsWith('--')) || '').toLowerCase().trim();
const yes = args.includes('--yes');
const force = args.includes('--force');

if (!email) {
  console.error('Usage: node src/deleteUser.js <email> [--yes] [--force]');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);
try {
  const user = await User.findOne({ email });
  if (!user) {
    console.log(`No user with email ${email}. Nothing to do.`);
    process.exit(0);
  }
  console.log(`Found: ${user.name} <${user.email}>  role=${user.role}  active=${user.isActive}`);

  const owner = await findOwner();
  if (owner && String(owner._id) === String(user._id)) {
    console.error('REFUSED: this is the owner account (first Super Admin). It can never be deleted.');
    process.exit(1);
  }
  if (user.role === 'super_admin') {
    const others = await User.countDocuments({ role: 'super_admin', _id: { $ne: user._id } });
    if (others === 0) {
      console.error('REFUSED: this is the last Super Admin.');
      process.exit(1);
    }
  }

  const id = user._id;
  const refs = {
    'patients created': await Patient.countDocuments({ createdBy: id }),
    'orders created': await Order.countDocuments({ createdBy: id }),
    'tests received/started/handled': await OrderTest.countDocuments({
      $or: [
        { receivedBy: id }, { startedBy: id },
        { 'receivingHistory.by': id }, { 'workHistory.by': id },
        { 'workHistory.from': id }, { 'workHistory.to': id },
      ],
    }),
    'results entered/finalized': await Result.countDocuments({
      $or: [{ enteredBy: id }, { finalizedBy: id }, { 'history.by': id }],
    }),
    'reports approved/rejected/created/downloaded': await Report.countDocuments({
      $or: [
        { approvedBy: id }, { 'versions.createdBy': id },
        { 'decisions.by': id }, { 'downloads.by': id },
      ],
    }),
  };
  let total = 0;
  for (const [what, n] of Object.entries(refs)) {
    console.log(`  ${what}: ${n}`);
    total += n;
  }

  if (!yes) {
    console.log('\nDRY RUN: nothing was deleted. Add --yes to delete this account.');
  } else if (total > 0 && !force) {
    console.error(
      '\nREFUSED: this account appears in old records. Deleting it would blank its name in the history.\n' +
        'Block the account in the Users screen instead, or run again with --yes --force.'
    );
    process.exit(1);
  } else {
    // Open tests go back to the queue first, so none stays stuck on a person who no longer exists.
    // The history records the owner as the one who released them, since the owner runs this script.
    const released = await releaseOpenTests(id, owner?._id || id, new Date(), 'Technician deleted');
    if (released > 0) console.log(`\n${released} open test(s) went back to the queue.`);
    await User.deleteOne({ _id: id });
    console.log(`\nDELETED ${email} permanently.`);
  }
} finally {
  await mongoose.disconnect();
}
