import Report from '../models/Report.js';
import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';
import Result from '../models/Result.js';
import { generateReportPdf } from './pdfService.js';
import { isDuplicateOn } from '../utils/createWithRetry.js';

// If the report was amended after approval, the new version replaces the approved one
// and its PDF must say so. Older amendments were saved as 'rejected' with this prefix.
const OLD_PREFIX = 'Amended after approval: ';
const findAmendment = (decisions) => {
  const lastApproved = decisions.map((d) => d.action).lastIndexOf('approved');
  if (lastApproved === -1) return null;
  const amend = decisions
    .slice(lastApproved + 1)
    .find((d) => d.action === 'amended' || (d.reason || '').startsWith(OLD_PREFIX));
  if (!amend) return null;
  return {
    replaces: decisions[lastApproved].version,
    approvedAt: decisions[lastApproved].at,
    amendedAt: amend.at,
    reason: (amend.reason || '').replace(OLD_PREFIX, ''),
  };
};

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

  if (report) {
    // Resubmit after a reject or an amend. Several tests can finish at the same
    // moment, so only one request may add the next version.
    const version = report.versions.length + 1;
    const { fileName, buffer } = await generateReportPdf({
      reportId: report.reportId,
      version,
      patient: order.patient,
      order,
      results,
      amendment: findAmendment(report.decisions),
    });

    // Atomic: succeeds only if the report is still rejected and nobody added this version yet
    const updated = await Report.findOneAndUpdate(
      { _id: report._id, status: 'rejected', versions: { $size: version - 1 } },
      {
        $set: { status: 'under_validation' },
        $push: {
          versions: {
            version,
            pdfPath: fileName,
            pdfData: buffer,
            createdBy: userId,
            createdAt: new Date(),
            resultIds: results.map((r) => r._id),
          },
        },
      },
      { new: true }
    );
    if (!updated) {
      return { error: 'The report was just submitted by someone else', status: 409 };
    }
    return { report: updated };
  }

  report = new Report({ order: order._id });
  const version = 1;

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
      // Another test of this order created the report at the same moment
      if (err.code === 11000 && err.keyPattern?.order) {
        return { error: 'The report was just submitted by someone else', status: 409 };
      }
      const canRetry = report.isNew && isDuplicateOn(err, 'reportId') && i < tries - 1;
      if (!canRetry) throw err;
      report.versions.pop();
      report.reportId = undefined;
    }
  }
  return { error: 'Could not create report, try again', status: 500 };
};
