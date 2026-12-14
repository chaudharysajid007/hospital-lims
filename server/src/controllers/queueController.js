import OrderTest from '../models/OrderTest.js';
import TestCatalog from '../models/TestCatalog.js';
import Result from '../models/Result.js';
import User from '../models/User.js';
import { normalValuesOf } from '../utils/descriptive.js';
import { ageInDays, ageText } from '../utils/age.js';
import { ageRangeFor, AGE_NOT_EXACT } from '../utils/ageRange.js';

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

const childRefs = (params, ageDays) => {
  const refs = {};
  for (const p of params) {
    const child = ageRangeFor(p, ageDays);
    if (child?.band) refs[p.name] = { low: child.band.low, high: child.band.high, label: child.band.label };
    else if (child?.unknown) refs[p.name] = { label: AGE_NOT_EXACT };
  }
  return refs;
};

export const getWorkItem = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.id)
      .populate({
        path: 'order',
        select: 'orderId priority patient createdAt',
        populate: { path: 'patient', select: 'patientId name age ageUnit gender createdAt' },
      })
      .populate('startedBy', 'name')
      .populate('workHistory.from workHistory.to workHistory.by', 'name')
      .lean();

    if (!ot) return res.status(404).json({ message: 'Test not found' });

    const catalog = await TestCatalog.findById(ot.test).lean();
    const result = await Result.findOne({ orderTest: ot._id }).lean();

    res.json({
      test: ot,
      parameters: catalog?.parameters || [],
      allowedValues: catalog?.allowedValues || [],
      fields: catalog?.fields || [],
      normalValues: normalValuesOf(catalog),
      // Age on the order date, and the child range for each parameter that has one
      ageText: ageText(ot.order.patient, ot.order.createdAt),
      ageRefs: childRefs(catalog?.parameters || [], ageInDays(ot.order.patient, ot.order.createdAt)),
      result,
    });
  } catch (err) {
    next(err);
  }
};

// Super Admin moves a test that is in progress to another active technician
export const handOverTest = async (req, res, next) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) return res.status(400).json({ message: 'A reason is required to hand over a test' });
    if (reason.length > 500) {
      return res.status(400).json({ message: 'Keep the reason to 500 characters or fewer' });
    }
    const toId = req.body?.toUserId;
    const to = /^[a-f0-9]{24}$/.test(String(toId)) ? await User.findById(toId) : null;
    if (!to || to.role !== 'technician' || !to.isActive || to.deletedAt) {
      return res.status(400).json({ message: 'Pick an active technician to hand this test to' });
    }

    const ot = await OrderTest.findById(req.params.id);
    if (!ot) return res.status(404).json({ message: 'Test not found' });
    if (ot.status !== 'in_progress') {
      return res.status(409).json({ message: `Only a test in progress can be handed over (status: ${ot.status})` });
    }
    if (String(ot.startedBy) === String(to._id)) {
      return res.status(409).json({ message: 'This test is already with that technician' });
    }

    const now = new Date();
    // Only succeeds if nobody else moved the test in the meantime
    const moved = await OrderTest.findOneAndUpdate(
      { _id: ot._id, status: 'in_progress', startedBy: ot.startedBy },
      {
        $set: { startedBy: to._id, startedAt: now },
        $push: { workHistory: { action: 'handed_over', from: ot.startedBy, to: to._id, by: req.user._id, at: now, reason } },
      },
      { new: true }
    );
    if (!moved) {
      return res.status(409).json({ message: 'This test changed while you were handing it over. Reload and try again.' });
    }
    res.json({ test: moved });
  } catch (err) {
    next(err);
  }
};
