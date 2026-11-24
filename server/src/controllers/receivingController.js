import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';

const ACTIONS = ['accept', 'reject'];

export const receiveTests = async (req, res, next) => {
  try {
    const { decisions } = req.body;

    if (!Array.isArray(decisions) || decisions.length === 0) {
      return res.status(400).json({ message: 'decisions must be a non-empty list' });
    }

    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const orderTests = await OrderTest.find({ order: order._id });
    const byCode = new Map(orderTests.map((t) => [t.testSnapshot.code, t]));

    // Validate every decision first, so nothing is saved if one is bad
    const seen = new Set();
    const plan = [];

    for (const d of decisions) {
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

      plan.push({ ot, action: d.action, reason });
    }

    // Apply
    const now = new Date();

    for (const { ot, action, reason } of plan) {
      if (action === 'accept') {
        ot.status = 'received';
        ot.receivedBy = req.user._id;
        ot.receivedAt = now;
                ot.rejectionReason = undefined;
        ot.receivingHistory.push({ action: 'received', by: req.user._id, at: now });
      } else {
        ot.status = 'rejected';
        ot.rejectionReason = reason;
        ot.receivingHistory.push({ action: 'rejected', by: req.user._id, at: now, reason });
      }
      await ot.save();
    }

    const updated = await OrderTest.find({ order: order._id }).sort({ createdAt: 1 });
    res.json({ order: order.orderId, tests: updated });
  } catch (err) {
    next(err);
  }
};
