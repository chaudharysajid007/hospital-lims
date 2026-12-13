import crypto from 'crypto';
import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';

const ACTIONS = ['accept', 'reject'];
const LOCK_MS = 10000; // a lock older than this is left over from a crash
const WAIT_MS = 3000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Only one receiving save per order at a time. Others wait their turn (a few ms),
// then see the saved statuses, so the same test can never be received twice.
const lockOrder = async (orderId) => {
  const token = crypto.randomUUID();
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    const now = new Date();
    const got = await Order.findOneAndUpdate(
      {
        _id: orderId,
        $or: [
          { 'receivingLock.token': { $exists: false } },
          { 'receivingLock.at': { $lt: new Date(now.getTime() - LOCK_MS) } },
        ],
      },
      { $set: { receivingLock: { token, at: now } } }
    );
    if (got) return token;
    await sleep(25 + Math.random() * 25);
  }
  return null;
};

const unlockOrder = (orderId, token) =>
  Order.updateOne({ _id: orderId, 'receivingLock.token': token }, { $unset: { receivingLock: '' } });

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

    const token = await lockOrder(order._id);
    if (!token) {
      return res.status(409).json({ message: 'Someone else is saving this order right now. Try again in a moment.' });
    }
    try {
      return await applyDecisions(req, res, order, decisions);
    } finally {
      await unlockOrder(order._id, token);
    }
  } catch (err) {
    next(err);
  }
};

const applyDecisions = async (req, res, order, decisions) => {
  const me = String(req.user._id);
  const whoDid = (ot) =>
    String(ot.receivedBy || ot.receivingHistory?.at(-1)?.by || '') === me ? 'by you' : 'by someone else';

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
        return res.status(409).json({
          message: `Test ${code} was already ${ot.status === 'rejected' ? 'rejected' : 'received'} ${whoDid(ot)}. Nothing was saved.`,
        });
      }
    }

    if (d.action === 'accept') {
      if (ot.status !== 'ordered' && ot.status !== 'rejected') {
        return res.status(409).json({
          message: `Test ${code} was already received ${whoDid(ot)}. Nothing was saved.`,
        });
      }
    }

    plan.push({ ot, code, action: d.action, reason, prevStatus: ot.status });
  }

  // Apply. Each update only works if the test is still in the status we saw,
  // so two people receiving the same test at once cannot both succeed.
  const now = new Date();
  const by = req.user._id;

  const done = [];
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
      // Someone changed it outside receiving: undo this request's earlier saves
      await Promise.all(done.map(undoDecision));
      return res.status(409).json({
        message: `Test ${code} was just changed by someone else. Nothing was saved. Refresh and try again.`,
      });
    }
    done.push({ ot, action, by, now });
  }

  const updated = await OrderTest.find({ order: order._id }).sort({ createdAt: 1 });
  return res.json({ order: order.orderId, tests: updated });
};

const undoDecision = ({ ot, action, by, now }) => {
  const set = { status: ot.status };
  const unset = {};
  for (const f of ['receivedBy', 'receivedAt', 'rejectionReason']) {
    if (ot[f] !== undefined && ot[f] !== null) set[f] = ot[f];
    else unset[f] = '';
  }
  return OrderTest.updateOne(
    { _id: ot._id, status: action === 'accept' ? 'received' : 'rejected' },
    { $set: set, $unset: unset, $pull: { receivingHistory: { by, at: now } } }
  );
};
