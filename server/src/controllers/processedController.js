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

    // Every test finalized on this day, even if its report was later sent back
    const inDay = { $gte: start, $lt: end };
    const rows = await Result.find({
      $or: [
        { history: { $elemMatch: { action: 'finalized', at: inDay } } },
        { status: 'final', finalizedAt: inDay },
      ],
    })
      .populate({
        path: 'order',
        select: 'orderId priority patient',
        populate: { path: 'patient', select: 'patientId name age gender' },
      })
      .populate('orderTest', 'status testSnapshot')
      .populate('enteredBy', 'name')
      .populate('finalizedBy', 'name')
      .populate('history.by', 'name')
      .lean();

    for (const r of rows) {
      // The last time it was finalized on this day, and whether it was sent back after that
      const h = r.history || [];
      const i = h.findLastIndex((e) => e.action === 'finalized' && e.at >= start && e.at < end);
      r.dayFinal = i >= 0 ? h[i] : { at: r.finalizedAt, by: r.finalizedBy };
      r.sentBack = i >= 0 && h.slice(i + 1).some((e) => e.action === 'reopened');
    }
    rows.sort((a, b) => b.dayFinal.at - a.dayFinal.at);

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
      finalizedBy: r.dayFinal.by?.name,
      finalizedAt: r.dayFinal.at,
      status: r.orderTest.status,
      sentBack: r.sentBack,
    }));

    res.json({ date, count: processed.length, processed });
  } catch (err) {
    next(err);
  }
};
