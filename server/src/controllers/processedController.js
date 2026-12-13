import Result from '../models/Result.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PK_OFFSET_MS = 5 * 60 * 60 * 1000;

const pkToday = () => new Date(Date.now() + PK_OFFSET_MS).toISOString().slice(0, 10);

export const getProcessed = async (req, res, next) => {
  try {
    const date = req.query.date || pkToday();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ message: 'date must be in YYYY-MM-DD format' });
    }

    const start = new Date(`${date}T00:00:00.000+05:00`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

    const check = new Date(`${date}T00:00:00.000Z`);
    if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== date) {
      return res.status(400).json({ message: 'Invalid date' });
    }

    const rows = await Result.find({
      status: 'final',
      finalizedAt: { $gte: start, $lt: end },
    })
      .populate({
        path: 'order',
        select: 'orderId priority patient',
        populate: { path: 'patient', select: 'patientId name age gender' },
      })
      .populate('orderTest', 'status testSnapshot')
      .populate('enteredBy', 'name')
      .populate('finalizedBy', 'name')
      .sort({ finalizedAt: -1 })
      .lean();

    const dept = req.query.department;
    const q = (req.query.q || '').trim();
    const pattern = q ? new RegExp(escapeRegex(q), 'i') : null;

    const filtered = rows.filter((r) => {
      if (dept && r.orderTest.testSnapshot.department !== dept) return false;
      if (pattern) {
        const p = r.order.patient;
        return (
          pattern.test(p.name) ||
          pattern.test(p.patientId) ||
          pattern.test(r.order.orderId)
        );
      }
      return true;
    });

    const processed = filtered.map((r) => ({
      resultId: r._id,
      date,
      patient: r.order.patient,
      orderId: r.order.orderId,
      test: r.testSnapshot.name,
      specimenType: r.orderTest.testSnapshot.specimenType,
      department: r.orderTest.testSnapshot.department,
      enteredBy: r.enteredBy?.name,
      finalizedBy: r.finalizedBy?.name,
      finalizedAt: r.finalizedAt,
      status: r.orderTest.status,
    }));

    res.json({ date, count: processed.length, processed });
  } catch (err) {
    next(err);
  }
};
