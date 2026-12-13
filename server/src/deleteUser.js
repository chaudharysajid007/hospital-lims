// Permanently deletes one user account.
//   node src/deleteUser.js <email>                  -> only shows what would happen (nothing is deleted)
//   node src/deleteUser.js <email> --yes            -> deletes the account (only if it never did any work)
//   node src/deleteUser.js <email> --yes --force    -> deletes it even if old records mention it
//                                                     (old history will show a blank name for that person)
// Someone already deleted from the Users screen is found by the email they used to have.
// If a current user has that email now, the current user is picked; add --deleted to pick the deleted one.
// If several deleted users had that email, they are listed; add --id=<id> to pick one.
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
const pickId = (args.find((a) => a.startsWith('--id=')) || '').slice(5).trim();
// --id=<id> always means one of the deleted users
const wantDeleted = args.includes('--deleted') || !!pickId;

if (!email) {
  console.error('Usage: node src/deleteUser.js <email> [--yes] [--force] [--deleted] [--id=<id>]');
  process.exit(1);
}

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '?');
const describe = (u) =>
  `${u.name} <${u.email}>  role=${u.role}  active=${u.isActive}` +
  (u.deletedAt ? `  (deleted from the Users screen on ${day(u.deletedAt)}, email was ${u.deletedEmail})` : '');

await mongoose.connect(process.env.MONGO_URI);
try {
  // Users deleted from the Users screen had their email changed, so look them up by the email they used to have
  const current = await User.findOne({ email });
  const deleted = await User.find({ deletedEmail: email, deletedAt: { $exists: true } }).sort({ deletedAt: 1 });

  let user = null;
  if (current && !wantDeleted) {
    user = current;
    if (deleted.length > 0) {
      console.log(`Note: ${deleted.length} deleted user(s) also had this email. This run is about the current user.`);
      console.log('      Add --deleted to pick the deleted one instead.');
    }
  } else {
    let pool = deleted;
    if (pickId) pool = deleted.filter((u) => String(u._id) === pickId);
    if (pool.length === 0) {
      if (pickId) {
        console.error(`REFUSED: no deleted user with id ${pickId} had email ${email}.`);
        process.exit(1);
      }
      console.log(`No ${wantDeleted ? 'deleted ' : ''}user with email ${email}. Nothing to do.`);
      process.exit(0);
    }
    if (pool.length > 1) {
      console.error(`REFUSED: ${pool.length} deleted users had email ${email}:`);
      for (const u of pool) console.error(`  --id=${u._id}  ${describe(u)}`);
      console.error('Run again with the --id=... of the one you mean.');
      process.exit(1);
    }
    user = pool[0];
  }
  console.log(`Found: ${describe(user)}`);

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
    console.log(`\nDELETED ${user.name} <${user.deletedEmail || user.email}> (id ${id}) permanently.`);
  }
} finally {
  await mongoose.disconnect();
}
