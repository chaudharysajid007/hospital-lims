import 'dotenv/config';
import mongoose from 'mongoose';
import User from './models/User.js';

const [rawEmail, password] = process.argv.slice(2);
const email = (rawEmail || '').toLowerCase().trim();

if (!email || !password) {
  console.error('Usage: node src/seed.js <email> <password>');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);

const existing = await User.findOne({ email });

if (existing) {
  console.log('User already exists, nothing created.');
} else {
  await User.create({
    name: 'Super Admin',
    email,
    password,
    role: 'super_admin',
  });
  console.log(`Super Admin created: ${email}`);
}

await mongoose.disconnect();
