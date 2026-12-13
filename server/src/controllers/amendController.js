import Report from '../models/Report.js';
import Order from '../models/Order.js';
import OrderTest from '../models/OrderTest.js';
import Result from '../models/Result.js';

const MAX_REASON = 500;

// Super Admin corrects an already APPROVED report: the report goes back to
// "rejected", every test returns to the technician, and the old versions stay.
export const amendReport = async (req, res, next) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) {
      return res.status(400).json({ message: 'A reason is required to amend an approved report' });
    }
    if (reason.length > MAX_REASON) {
      return res.status(400).json({ message: `Keep the reason to ${MAX_REASON} characters or fewer` });
    }

    const order = await Order.findOne({ orderId: String(req.params.orderId) });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const report = await Report.findOne({ order: order._id });
    if (!report) return res.status(404).json({ message: 'No report for this order yet' });

    if (report.status !== 'approved') {
      return res.status(409).json({
        message: `Only an approved report can be amended (status: ${report.status})`,
      });
    }

    const now = new Date();

    // Atomic: only one request can amend, and only while it is still approved
    const claimed = await Report.findOneAndUpdate(
      { _id: report._id, status: 'approved' },
      {
        $set: { status: 'rejected' },
        $unset: { approvedBy: '', approvedAt: '' },
        $push: {
          decisions: {
            action: 'amended',
            by: req.user._id,
            at: now,
            reason,
            version: report.versions.length,
          },
        },
      },
      { new: true }
    );
    if (!claimed) {
      return res.status(409).json({ message: 'Report was just changed by someone else' });
    }

    // Send every test back to the technician
    const tests = await OrderTest.find({ order: order._id });
    for (const ot of tests) {
      const result = await Result.findOne({ orderTest: ot._id });
      if (!result || result.status !== 'final') continue;

      const owner = result.finalizedBy || result.enteredBy;

      result.status = 'draft';
      result.finalizedBy = undefined;
      result.finalizedAt = undefined;
      result.history.push({
        action: 'reopened',
        by: req.user._id,
        at: now,
        reason: `Report amended: ${reason}`,
      });
      await result.save();

      ot.status = 'in_progress';
      ot.startedBy = owner;
      ot.startedAt = now;
      await ot.save();
    }

    res.json({ report: claimed });
  } catch (err) {
    next(err);
  }
};
