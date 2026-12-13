import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';

const ACTIONS = ['accept', 'reject'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const receiveTests = async (req, res, next) => {
  try {
    const { decisions } = req.body;

    if (!Array.isArray(decisions) || decisions.length === 0) {
      return res.status(400).json({ message: 'decisions must be a non-empty list' });
    }

    const order = await Order.findOne({ orderId: String(req.params.orderId) });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const orderTests = await OrderTest.find({ order: order._id });
    const byCode = new Map(orderTests.map((t) => [t.testSnapshot.code, t]));

    // Validate every decision first, so nothing is saved if one is bad
    const seen = new Set();
    const plan = [];

    for (const d of decisions) {
      if (!isObj(d)) {
        return res.status(400).json({ message: 'Each decision must be an object' });
      }
      if (d.testCode !== undefined && typeof d.testCode !== 'string') {
        return res.status(400).json({ message: 'testCode must be text' });
      }
      if (d.reason !== undefined && d.reason !== null && typeof d.reason !== 'string') {
        return res.status(400).json({ message: 'reason must be text' });
      }

      const code = String(d.testCode || '').toUpperCase().trim();
      const reason = (d.reason || '').trim();
      const ot = byCode.get(code);

      if (!ot) {
        return res.status(400).json({ message: `Test ${code || '(missing)'} is not in this order` });
      }
      if (seen.has(code)) {
        return res.status(400).json({ message: `Test ${code} appears twice in the request` });
      }
      seen.add(code);

      if (!ACTIONS.includes(d.action)) {
        return res.status(400).json({ message: `Test ${code}: action must be accept or reject` });
      }

      if (d.action === 'reject') {
        if (!reason) {
          return res.status(400).json({ message: `Test ${code}: a rejection reason is required` });
        }
        if (ot.status !== 'ordered') {
          return res.status(409).json({ message: `Test ${code} cannot be rejected (status: ${ot.status})` });
        }
      }

      if (d.action === 'accept') {
        if (ot.status !== 'ordered' && ot.status !== 'rejected') {
          return res.status(409).json({ message: `Test ${code} is already received (status: ${ot.status})` });
        }
      }

      plan.push({ ot, code, action: d.action, reason, prevStatus: ot.status });
    }

    // Apply. Each update only works if the test is still in the status we saw,
    // so two people receiving the same test at once cannot both succeed.
    const now = new Date();
    const by = req.user._id;

    for (const { ot, code, action, reason, prevStatus } of plan) {
      const update =
        action === 'accept'
          ? {
              $set: { status: 'received', receivedBy: by, receivedAt: now },
              $unset: { rejectionReason: '' },
              $push: { receivingHistory: { action: 'received', by, at: now } },
            }
          : {
              $set: { status: 'rejected', rejectionReason: reason },
              $push: { receivingHistory: { action: 'rejected', by, at: now, reason } },
            };

      const r = await OrderTest.updateOne({ _id: ot._id, status: prevStatus }, update);
      if (r.modifiedCount === 0) {
        return res.status(409).json({
          message: `Test ${code} was just changed by someone else. Refresh and try again.`,
        });
      }
    }

    const updated = await OrderTest.find({ order: order._id }).sort({ createdAt: 1 });
    res.json({ order: order.orderId, tests: updated });
  } catch (err) {
    next(err);
  }
};
