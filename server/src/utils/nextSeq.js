import Counter from '../models/Counter.js';

// Highest number already used, so a new counter starts after existing records.
export const highestUsed = async (Model, field, filter = {}) => {
  const count = await Model.countDocuments(filter);
  const last = await Model.findOne(filter).sort({ [field]: -1 }).select(field).lean();
  const m = last && String(last[field]).match(/(\d+)$/);
  return Math.max(count, m ? Number(m[1]) : 0);
};

// Gives the next number for a key. MongoDB's $inc is atomic, so two requests
// at the same moment always get different numbers (no retries needed).
export const nextSeq = async (key, baseFn) => {
  const exists = await Counter.exists({ _id: key });
  if (!exists) {
    const base = await baseFn();
    try {
      await Counter.updateOne({ _id: key }, { $setOnInsert: { seq: base } }, { upsert: true });
    } catch (err) {
      if (err.code !== 11000) throw err; // another request created it first: fine
    }
  }
  const doc = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
};
