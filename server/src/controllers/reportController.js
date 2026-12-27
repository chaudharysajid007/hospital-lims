import Report, { REPORT_STATUSES } from '../models/Report.js';
import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';
import Result from '../models/Result.js';
import { giveBack } from '../utils/handBack.js';
import { renderReportPdf } from '../services/pdfService.js';
import { submitReport } from '../services/reportService.js';

export const createReport = async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    // Same safe path as the automatic submit after the last finalize
    const outcome = await submitReport(order._id, req.user._id);
    if (outcome.error) return res.status(outcome.status).json({ message: outcome.error });

    res.status(201).json({ report: outcome.report });
  } catch (err) {
    next(err);
  }
};

export const getReport = async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const report = await Report.findOne({ order: order._id })
      .select('-versions.snapshot')
      .populate('versions.createdBy', 'name')
      .populate('decisions.by', 'name')
      .populate('approvedBy', 'name');

    if (!report) return res.status(404).json({ message: 'No report for this order yet' });

    res.json({ report });
  } catch (err) {
    next(err);
  }
};

export const approveReport = async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const report = await Report.findOne({ order: order._id });
    if (!report) return res.status(404).json({ message: 'No report for this order yet' });

    if (report.status !== 'under_validation') {
      return res.status(409).json({ message: `Report is not awaiting validation (status: ${report.status})` });
    }

    const now = new Date();
    const version = report.versions.length;

    // Atomic: succeeds only if the report is still under validation right now
    const approved = await Report.findOneAndUpdate(
      { _id: report._id, status: 'under_validation' },
      {
        $set: { status: 'approved', approvedBy: req.user._id, approvedAt: now },
        $push: { decisions: { action: 'approved', by: req.user._id, at: now, version } },
      },
      { new: true }
    );
    if (!approved) {
      return res.status(409).json({ message: 'Report was just approved or rejected by someone else' });
    }

    res.json({ report: approved });
  } catch (err) {
    next(err);
  }
};

export const rejectReport = async (req, res, next) => {
  try {
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) {
      return res.status(400).json({ message: 'A rejection reason is required' });
    }

    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const report = await Report.findOne({ order: order._id });
    if (!report) return res.status(404).json({ message: 'No report for this order yet' });

    if (report.status !== 'under_validation') {
      return res.status(409).json({ message: `Report is not awaiting validation (status: ${report.status})` });
    }

    const now = new Date();

    // Atomic: succeeds only if the report is still under validation right now
    const claimed = await Report.findOneAndUpdate(
      { _id: report._id, status: 'under_validation' },
      {
        $set: { status: 'rejected' },
        $push: {
          decisions: {
            action: 'rejected',
            by: req.user._id,
            at: now,
            reason,
            version: report.versions.length,
          },
        },
      },
      { new: true }
    );
    if (!claimed) {
      return res.status(409).json({ message: 'Report was just approved or rejected by someone else' });
    }
    report.status = claimed.status;
    report.decisions = claimed.decisions;

    // Send every test of this order back to the technician's work queue
    const tests = await OrderTest.find({ order: order._id });
    for (const ot of tests) {
      const result = await Result.findOne({ orderTest: ot._id });
      if (!result || result.status !== 'final') continue;

      const owner = result.finalizedBy || result.enteredBy;

      result.status = 'draft';
      result.finalizedBy = undefined;
      result.finalizedAt = undefined;
      result.history.push({
        action: 'reopened',
        by: req.user._id,
        at: now,
        reason: `Report rejected: ${reason}`,
      });
      await result.save();

      await giveBack(ot, owner, req.user._id, now);
    }

    res.json({ report });
  } catch (err) {
    next(err);
  }
};

export const downloadReport = async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const report = await Report.findOne({ order: order._id });
    if (!report || report.versions.length === 0) {
      return res.status(404).json({ message: 'No report for this order yet' });
    }

    if (req.user.role === 'receptionist' && report.status !== 'approved') {
      return res.status(403).json({ message: 'This report is not approved yet' });
    }

    const latest = report.versions[report.versions.length - 1];
    if (!latest.snapshot) {
      return res.status(410).json({ message: 'This report version has no saved data. Send it again from the work queue.' });
    }

    // The signature shows when this version was approved (still true while a correction is in progress)
    const approval = report.decisions.filter((d) => d.action === 'approved' && d.version === latest.version).pop();
    const pdf = await renderReportPdf(latest.snapshot, { approvedAt: approval ? approval.at : null });

    report.downloads.push({ by: req.user._id, version: latest.version });
    await report.save();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${report.reportId}-v${latest.version}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdf);
  } catch (err) {
    next(err);
  }
};

export const listReports = async (req, res, next) => {
  try {
    const forced = { technician: 'rejected', receptionist: 'approved' }[req.user.role];
    const status = forced || req.query.status || 'under_validation';

    if (!REPORT_STATUSES.includes(status)) {
      return res.status(400).json({ message: `status must be one of: ${REPORT_STATUSES.join(', ')}` });
    }

    const filter = { status };
    if (req.query.approvedSince !== undefined) {
      const raw = req.query.approvedSince;
      const since = typeof raw === 'string' ? new Date(raw) : null;
      if (!since || Number.isNaN(since.getTime())) {
        return res.status(400).json({ message: 'approvedSince must be a valid date' });
      }
      filter.approvedAt = { $gte: since };
    }

    const [reports, total] = await Promise.all([
      Report.find(filter)
        .select('-versions.snapshot')
        .populate({
          path: 'order',
          select: 'orderId patient',
          populate: { path: 'patient', select: 'patientId name' },
        })
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
      Report.countDocuments(filter),
    ]);

    res.json({ status, count: reports.length, total, reports });
  } catch (err) {
    next(err);
  }
};