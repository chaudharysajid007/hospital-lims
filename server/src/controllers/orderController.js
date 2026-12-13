import { createWithRetry } from '../utils/createWithRetry.js';
import Order, { PRIORITIES } from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';
import Patient from '../models/Patient.js';
import TestCatalog from '../models/TestCatalog.js';
import Result from '../models/Result.js';
import Report from '../models/Report.js';
import { computeOrderStatus } from '../utils/orderStatus.js';

export const createOrder = async (req, res, next) => {
  try {
    const { patientId, testCodes, priority, referringDoctor, clinicalNotes } = req.body;

    if (
      typeof patientId !== 'string' ||
      !patientId ||
      !Array.isArray(testCodes) ||
      testCodes.length === 0 ||
      testCodes.some((c) => typeof c !== 'string')
    ) {
      return res.status(400).json({ message: 'patientId and at least one test code are required' });
    }

    for (const [label, val] of [['referringDoctor', referringDoctor], ['clinicalNotes', clinicalNotes]]) {
      if (val !== undefined && val !== null && (typeof val !== 'string' || val.length > 500)) {
        return res.status(400).json({ message: `${label} must be text up to 500 characters` });
      }
    }

    if (priority && !PRIORITIES.includes(priority)) {
      return res.status(400).json({ message: `priority must be one of: ${PRIORITIES.join(', ')}` });
    }

    const patient = await Patient.findOne({ patientId });
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const codes = [...new Set(testCodes.map((c) => String(c).toUpperCase().trim()))];
    const tests = await TestCatalog.find({ code: { $in: codes }, isActive: true });

    if (tests.length !== codes.length) {
      const found = tests.map((t) => t.code);
      const missing = codes.filter((c) => !found.includes(c));
      return res.status(400).json({ message: `Unknown or inactive test code(s): ${missing.join(', ')}` });
    }

    const order = await createWithRetry(Order, 'orderId', {
      patient: patient._id,
      priority,
      referringDoctor,
      clinicalNotes,
      createdBy: req.user._id,
    });

    const orderTests = await OrderTest.insertMany(
      tests.map((t) => ({
        order: order._id,
        test: t._id,
        testSnapshot: {
          code: t.code,
          name: t.name,
          department: t.department,
          specimenType: t.specimenType,
          templateType: t.templateType,
        },
      }))
    );

    res.status(201).json({ order, tests: orderTests });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

export const getOrder = async (req, res, next) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId })
      .populate('patient')
      .populate('createdBy', 'name role');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const tests = await OrderTest.find({ order: order._id })
      .populate('receivedBy', 'name')
      .populate('startedBy', 'name')
      .populate('receivingHistory.by', 'name')
      .sort({ createdAt: 1 })
      .lean();

    const results = await Result.find({ order: order._id })
      .populate('finalizedBy', 'name')
      .select('orderTest status finalizedAt finalizedBy')
      .lean();
    const resultByTest = new Map(results.map((r) => [String(r.orderTest), r]));

    const detailed = tests.map((t) => ({
      ...t,
      result: resultByTest.get(String(t._id)) || null,
    }));

    const report = await Report.findOne({ order: order._id }).select('status approvedAt').lean();

    res.json({
      order,
      status: computeOrderStatus(tests),
      reportStatus: report ? report.status : null,
      tests: detailed,
    });
  } catch (err) {
    next(err);
  }
};