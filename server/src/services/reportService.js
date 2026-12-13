import Report from '../models/Report.js';
import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';
import Result from '../models/Result.js';
import { generateReportPdf } from './pdfService.js';
import { isDuplicateOn } from '../utils/createWithRetry.js';

export const submitReport = async (orderMongoId, userId) => {
  const order = await Order.findById(orderMongoId).populate('patient');
  if (!order) return { error: 'Order not found', status: 404 };

  const tests = await OrderTest.find({ order: order._id });
  const notDone = tests.filter((t) => t.status !== 'completed');
  if (tests.length === 0 || notDone.length > 0) {
    const names = notDone.map((t) => `${t.testSnapshot.name} (${t.status})`).join(', ');
    return { error: `All tests must be completed first. Not ready: ${names || 'no tests'}`, status: 409 };
  }

  const results = await Result.find({ order: order._id, status: 'final' }).sort({ createdAt: 1 });
  if (results.length !== tests.length) {
    return { error: 'Some tests have no finalized result', status: 409 };
  }

  let report = await Report.findOne({ order: order._id });
  if (report && report.status !== 'rejected') {
    return { error: `A report already exists (status: ${report.status})`, status: 409 };
  }
  if (!report) report = new Report({ order: order._id });

  const version = report.versions.length + 1;

  // The report ID is printed inside the PDF, so if another report took the same
  // ID at the same moment we must pick a new ID and build the PDF again.
  const tries = 6;
  for (let i = 0; i < tries; i += 1) {
    if (!report.reportId) await report.validate();

    const { fileName, buffer } = await generateReportPdf({
      reportId: report.reportId,
      version,
      patient: order.patient,
      order,
      results,
    });

    report.versions.push({
      version,
      pdfPath: fileName,
      pdfData: buffer,
      createdBy: userId,
      resultIds: results.map((r) => r._id),
    });
    report.status = 'under_validation';

    try {
      await report.save();
      return { report };
    } catch (err) {
      const canRetry = report.isNew && isDuplicateOn(err, 'reportId') && i < tries - 1;
      if (!canRetry) throw err;
      report.versions.pop();
      report.reportId = undefined;
    }
  }
  return { error: 'Could not create report, try again', status: 500 };
};
