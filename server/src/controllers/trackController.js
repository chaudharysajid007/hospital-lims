import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';
import Patient from '../models/Patient.js';
import { computeOrderStatus } from '../utils/orderStatus.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const trackOrders = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return res.status(400).json({ message: 'q is required (order ID, patient ID or patient name)' });
    }

    const pattern = new RegExp(escapeRegex(q), 'i');

    const patients = await Patient.find({
      $or: [{ name: pattern }, { patientId: pattern }, { phone: pattern }],
    }).select('_id');

    const orders = await Order.find({
      $or: [{ orderId: pattern }, { patient: { $in: patients.map((p) => p._id) } }],
    })
      .populate('patient', 'patientId name age ageUnit gender')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const ids = orders.map((o) => o._id);
    const allTests = await OrderTest.find({ order: { $in: ids } })
      .select('order status')
      .lean();

    const byOrder = new Map();
    for (const t of allTests) {
      const key = String(t.order);
      if (!byOrder.has(key)) byOrder.set(key, []);
      byOrder.get(key).push(t);
    }

    const results = orders.map((o) => {
      const tests = byOrder.get(String(o._id)) || [];
      return {
        orderId: o.orderId,
        patient: o.patient,
        priority: o.priority,
        createdAt: o.createdAt,
        testCount: tests.length,
        completedCount: tests.filter((t) => t.status === 'completed').length,
        status: computeOrderStatus(tests),
      };
    });

    res.json({ count: results.length, orders: results });
  } catch (err) {
    next(err);
  }
};
