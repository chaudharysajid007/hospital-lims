// Run on the server if the owner is locked out or forgot the password:
//   node src/resetOwner.js <new password>
// Sets a new password for the owner (the first Super Admin) and unblocks the account.
import 'dotenv/config';
import mongoose from 'mongoose';
import { findOwner } from './utils/owner.js';

const [password] = process.argv.slice(2);
if (!password || password.length < 8) {
  console.error('Usage: node src/resetOwner.js <new password, at least 8 characters>');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);
const owner = await findOwner();
if (!owner) {
  console.log('No Super Admin found. Create one with: node src/seed.js <email> <password>');
} else {
  owner.password = password;
  owner.isActive = true;
  await owner.save();
  console.log(`Owner ${owner.email}: password reset and account unblocked. Log in again.`);
}
await mongoose.disconnect();
