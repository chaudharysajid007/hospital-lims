import path from 'path';
import Report, { REPORT_STATUSES } from '../models/Report.js';
import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';
import Result from '../models/Result.js';
import { generateReportPdf, REPORTS_DIR } from '../services/pdfService.js';

export const createReport = async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId }).populate('patient');
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const tests = await OrderTest.find({ order: order._id });
    const notDone = tests.filter((t) => t.status !== 'completed');
    if (tests.length === 0 || notDone.length > 0) {
      const names = notDone.map((t) => `${t.testSnapshot.name} (${t.status})`).join(', ');
      return res.status(409).json({
        message: `All tests must be completed first. Not ready: ${names || 'no tests'}`,
      });
    }

    const results = await Result.find({ order: order._id, status: 'final' }).sort({ createdAt: 1 });
    if (results.length !== tests.length) {
      return res.status(409).json({ message: 'Some tests have no finalized result' });
    }

    let report = await Report.findOne({ order: order._id });

    if (report && report.status !== 'rejected') {
      return res.status(409).json({
        message: `A report already exists (status: ${report.status})`,
      });
    }

    if (!report) {
      report = new Report({ order: order._id });
    }

    const version = report.versions.length + 1;
    if (!report.reportId) {
      await report.validate();
    }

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
      createdBy: req.user._id,
      resultIds: results.map((r) => r._id),
    });
    report.status = 'under_validation';
    await report.save();

    res.status(201).json({ report });
  } catch (err) {
    next(err);
  }
};

export const getReport = async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const report = await Report.findOne({ order: order._id })
      .select('-versions.pdfData')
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

      ot.status = 'in_progress';
      ot.startedBy = owner;
      ot.startedAt = now;
      await ot.save();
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


    report.downloads.push({ by: req.user._id, version: latest.version });
    await report.save();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${latest.pdfPath}"`);
    res.setHeader('Cache-Control', 'no-store');
    if (latest.pdfData) {
      return res.send(latest.pdfData);
    }
    const fullPath = path.join(REPORTS_DIR, path.basename(latest.pdfPath));
    res.sendFile(fullPath, (err) => {
      if (err && !res.headersSent) next(err);
    });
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

    const reports = await Report.find({ status })
      .select('-versions.pdfData')
      .populate({
        path: 'order',
        select: 'orderId patient',
        populate: { path: 'patient', select: 'patientId name' },
      })
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    res.json({ status, count: reports.length, reports });
  } catch (err) {
    next(err);
  }
};