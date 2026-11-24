import Patient from './models/Patient.js';
import 'dotenv/config';
import mongoose from 'mongoose';
import Order from './models/Order.js';
import Result from './models/Result.js';
import { generateReportPdf } from './services/pdfService.js';

await mongoose.connect(process.env.MONGO_URI);

const order = await Order.findOne({ orderId: process.argv[2] || 'ORD-000003' }).populate('patient');
const results = await Result.find({ order: order._id, status: 'final' });

console.log(`Found ${results.length} finalized result(s)`);

const file = await generateReportPdf({
  reportId: 'RPT-TEST',
  version: 1,
  patient: order.patient,
  order,
  results,
});

console.log('PDF saved:', file);
await mongoose.disconnect();
