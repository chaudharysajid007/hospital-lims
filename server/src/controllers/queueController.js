import OrderTest from '../models/OrderTest.js';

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

    ot.status = 'in_progress';
    ot.startedBy = req.user._id;
    ot.startedAt = new Date();
    await ot.save();

    res.json({ test: ot });
  } catch (err) {
    next(err);
  }
};
