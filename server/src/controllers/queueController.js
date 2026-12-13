import OrderTest from '../models/OrderTest.js';
import TestCatalog from '../models/TestCatalog.js';
import Result from '../models/Result.js';

export const getQueue = async (req, res, next) => {
  try {
    const filter = { status: { $in: ['received', 'in_progress'] } };
    if (req.query.department) {
      filter['testSnapshot.department'] = req.query.department;
    }

    const rows = await OrderTest.find(filter)
      .populate({
        path: 'order',
        select: 'orderId priority patient createdAt',
        populate: { path: 'patient', select: 'patientId name age gender' },
      })
      .populate('startedBy', 'name')
      .lean();

    rows.sort((a, b) => {
      const pa = a.order.priority === 'urgent' ? 0 : 1;
      const pb = b.order.priority === 'urgent' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return new Date(a.receivedAt) - new Date(b.receivedAt);
    });

    res.json({ count: rows.length, queue: rows });
  } catch (err) {
    next(err);
  }
};

export const openTest = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.id);

    if (!ot) {
      return res.status(404).json({ message: 'Test not found' });
    }

    if (ot.status === 'in_progress') {
      const mine = String(ot.startedBy) === String(req.user._id);
      return res.status(mine ? 200 : 409).json(
        mine
          ? { message: 'Already open by you', test: ot }
          : { message: 'This test is already being processed by another user' }
      );
    }

    if (ot.status !== 'received') {
      return res.status(409).json({ message: `Cannot open a test with status: ${ot.status}` });
    }

    // Only succeeds if the test is still 'received', so two people cannot both open it.
    const opened = await OrderTest.findOneAndUpdate(
      { _id: ot._id, status: 'received' },
      { $set: { status: 'in_progress', startedBy: req.user._id, startedAt: new Date() } },
      { new: true }
    );
    if (!opened) {
      return res.status(409).json({ message: 'This test was just opened by another user' });
    }

    res.json({ test: opened });
  } catch (err) {
    next(err);
  }
};
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const GROUPS = {
  pending: ['received'],
  processing: ['in_progress'],
  completed: ['completed'],
};

export const listWorkspace = async (req, res, next) => {
  try {
    const group = req.query.group || 'pending';
    if (!GROUPS[group]) {
      return res.status(400).json({ message: 'group must be pending, processing or completed' });
    }

    const filter = { status: { $in: GROUPS[group] } };
    if (req.query.department) filter['testSnapshot.department'] = req.query.department;

    const q = (req.query.q || '').trim();
    let rows = await OrderTest.find(filter)
      .populate({
        path: 'order',
        select: 'orderId priority patient',
        populate: { path: 'patient', select: 'patientId name age gender' },
      })
      .populate('startedBy', 'name')
      .sort({ updatedAt: -1 })
      .limit(q ? 5000 : 200)
      .lean();

    // search text
    if (q) {
      const p = new RegExp(escapeRegex(q), 'i');
      rows = rows.filter(
        (r) =>
          p.test(r.testSnapshot.name) ||
          p.test(r.testSnapshot.code) ||
          p.test(r.order.orderId) ||
          p.test(r.order.patient.name) ||
          p.test(r.order.patient.patientId)
      );
    }

    res.json({ group, count: rows.length, rows });
  } catch (err) {
    next(err);
  }
};

export const getWorkItem = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.id)
      .populate({
        path: 'order',
        select: 'orderId priority patient',
        populate: { path: 'patient', select: 'patientId name age gender' },
      })
      .populate('startedBy', 'name')
      .lean();

    if (!ot) return res.status(404).json({ message: 'Test not found' });

    const catalog = await TestCatalog.findById(ot.test).lean();
    const result = await Result.findOne({ orderTest: ot._id }).lean();

    res.json({
      test: ot,
      parameters: catalog?.parameters || [],
      allowedValues: catalog?.allowedValues || [],
      result,
    });
  } catch (err) {
    next(err);
  }
};
