import Report from '../models/Report.js';
import Result from '../models/Result.js';
import OrderTest from '../models/OrderTest.js';
import Order from '../models/Order.js';
import TestCatalog from '../models/TestCatalog.js';
import { submitReport } from '../services/reportService.js';
import { releaseIfBlocked } from '../utils/handBack.js';
import { criticalLimits, criticalOf } from '../utils/critical.js';
import { descriptiveFlagOf } from '../utils/descriptive.js';
import { ageInDays } from '../utils/age.js';
import { ageRangeFor, AGE_NOT_EXACT } from '../utils/ageRange.js';

const has = (n) => n !== undefined && n !== null;

const pickRange = (param, gender) => {
  if (gender === 'male' && (has(param.refLowMale) || has(param.refHighMale))) {
    return { low: param.refLowMale, high: param.refHighMale };
  }
  if (gender === 'female' && (has(param.refLowFemale) || has(param.refHighFemale))) {
    return { low: param.refLowFemale, high: param.refHighFemale };
  }
  return { low: param.refLow, high: param.refHigh };
};

const computeFlag = (value, low, high) => {
  if (!has(low) && !has(high)) return 'none';
  if (has(low) && value < low) return 'low';
  if (has(high) && value > high) return 'high';
  return 'normal';
};

const sexSpecific = (p) =>
  has(p.refLowMale) || has(p.refHighMale) || has(p.refLowFemale) || has(p.refHighFemale);

// Gender "other" on a test with only male and female ranges: flag LOW or HIGH only
// when the value is low (or high) for both sexes. Shows the combined range.
const otherSexRange = (p, value) => {
  const m = [p.refLowMale, p.refHighMale];
  const f = [p.refLowFemale, p.refHighFemale];
  const known = (r) => has(r[0]) || has(r[1]);
  if (!known(m) || !known(f)) return { low: undefined, high: undefined, flag: 'none' };
  const fm = computeFlag(value, m[0], m[1]);
  const ff = computeFlag(value, f[0], f[1]);
  return {
    low: has(m[0]) && has(f[0]) ? Math.min(m[0], f[0]) : undefined,
    high: has(m[1]) && has(f[1]) ? Math.max(m[1], f[1]) : undefined,
    flag: fm === ff ? fm : 'none',
  };
};

// Accepts a finite number, or a plain decimal string like "12.5", ".5", "5." or "-6".
// Nothing else: no spaces inside, no "+", no exponents, no hex, no Infinity.
const NUMBER_RE = /^-?(\d+(\.\d*)?|\.\d+)$/;
const parseNumber = (raw) => {
  let n = null;
  if (typeof raw === 'number') n = raw;
  else if (typeof raw === 'string') {
    const s = raw.trim();
    if (!NUMBER_RE.test(s)) return null;
    n = Number(s);
  }
  if (n === null || !Number.isFinite(n) || Math.abs(n) > 10000000) return null;
  return n === 0 ? 0 : n; // turns -0 into 0
};

// A value may be negative only if the parameter's normal range goes below zero (e.g. base excess)
const canBeNegative = (p) =>
  [p.refLow, p.refHigh, p.refLowMale, p.refHighMale, p.refLowFemale, p.refHighFemale].some(
    (x) => has(x) && x < 0
  );

const badComment = (c) => c !== undefined && c !== null && typeof c !== 'string';

const canWork = (req, ot) => {
  const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
  return isAdmin || String(ot.startedBy) === String(req.user._id);
};

const STALE = {
  code: 'STALE',
  message: 'Someone else changed this result after you opened it. The latest values are shown now. Check them and save again.',
};

// The page sends the version it loaded (null if it saw no result). Old clients send none.
const isStale = (req, existing) => {
  const v = req.body?.version;
  if (v === undefined) return false;
  return v === null ? Boolean(existing) : !existing || existing.__v !== v;
};

const saveOrCreate = async (req, ot, existing, fields) => {
  const entry = { action: 'saved', by: req.user._id, at: new Date() };

  if (existing) {
    Object.assign(existing, fields);
    existing.history.push(entry);
    // optimisticConcurrency: throws VersionError if someone saved in between
    return existing.save();
  }

  return Result.create({
    orderTest: ot._id,
    order: ot.order,
    testSnapshot: {
      code: ot.testSnapshot.code,
      name: ot.testSnapshot.name,
      templateType: ot.testSnapshot.templateType,
    },
    ...fields,
    enteredBy: req.user._id,
    history: [entry],
  });
};

export const saveNumericDraft = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.orderTestId);
    if (!ot) return res.status(404).json({ message: 'Test not found' });

    if (ot.testSnapshot.templateType !== 'numeric') {
      return res.status(400).json({ message: 'This route is for numeric tests only' });
    }

    const existing = await Result.findOne({ orderTest: ot._id });
    if (existing && existing.status === 'final') {
      return res.status(409).json({ message: 'Result is finalized and locked' });
    }

    if (ot.status !== 'in_progress') {
      return res.status(409).json({ message: `Open the test first (status: ${ot.status})` });
    }

    if (!canWork(req, ot)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    if (isStale(req, existing)) return res.status(409).json(STALE);

    const { values, comment } = req.body;
    if (!Array.isArray(values) || values.length === 0) {
      return res.status(400).json({ message: 'values must be a non-empty list' });
    }
    if (badComment(comment)) {
      return res.status(400).json({ message: 'comment must be text' });
    }

    const catalog = await TestCatalog.findById(ot.test);
    if (!catalog || catalog.parameters.length === 0) {
      return res.status(400).json({ message: 'No parameters are configured for this test yet' });
    }

    const order = await Order.findById(ot.order).populate('patient', 'gender age ageUnit createdAt');
    const gender = order.patient.gender;
    // Age on the order date picks the child range, if the test has one
    const ageDays = ageInDays(order.patient, order.createdAt);

    const seen = new Set();
    const numericValues = [];

    for (const v of values) {
      if (!v || typeof v !== 'object' || typeof v.name !== 'string') {
        return res.status(400).json({ message: 'Each value needs a name and a value' });
      }
      const param = catalog.parameters.find((p) => p.name === v.name);
      if (!param) {
        return res.status(400).json({ message: `Unknown parameter: ${v.name}` });
      }
      if (seen.has(v.name)) {
        return res.status(400).json({ message: `Parameter ${v.name} appears twice` });
      }
      seen.add(v.name);

      const num = parseNumber(v.value);
      if (num === null) {
        return res
          .status(400)
          .json({ message: `Value for ${v.name} must be a number, like 12.5 or 0.5` });
      }
      if (num < 0 && !canBeNegative(param)) {
        return res.status(400).json({ message: `Value for ${v.name} cannot be negative` });
      }

      let crit = criticalLimits(param);
      let low;
      let high;
      let flag;
      let refNote;
      let refAge;
      const child = ageRangeFor(param, ageDays);
      if (child?.band) {
        ({ low, high } = child.band);
        flag = computeFlag(num, low, high);
        refAge = child.band.label;
        if (has(child.band.critLow) || has(child.band.critHigh)) {
          crit = {
            low: has(child.band.critLow) ? child.band.critLow : crit?.low,
            high: has(child.band.critHigh) ? child.band.critHigh : crit?.high,
          };
        }
      } else if (child?.unknown) {
        // A baby saved as "0 years": no range fits every month of the first year
        flag = 'none';
        refAge = AGE_NOT_EXACT;
      } else {
        ({ low, high } = pickRange(param, gender));
        flag = computeFlag(num, low, high);
        if (sexSpecific(param) && gender !== 'male' && gender !== 'female' && !has(low) && !has(high)) {
          ({ low, high, flag } = otherSexRange(param, num));
          refNote = 'Depends on sex';
        }
      }
      numericValues.push({
        name: param.name,
        unit: param.unit,
        value: num,
        refLow: low,
        refHigh: high,
        flag,
        refNote,
        refAge,
        critLow: crit?.low,
        critHigh: crit?.high,
        critical: crit ? criticalOf(num, crit.low, crit.high) : undefined,
      });
    }

    const result = await saveOrCreate(req, ot, existing, {
      numericValues,
      comment: typeof comment === 'string' ? comment.trim() : undefined,
    });
    res.json({ result });
  } catch (err) {
    if (err.name === 'VersionError' || err.code === 11000) return res.status(409).json(STALE);
    next(err);
  }
};

export const finalizeResult = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.orderTestId);
    if (!ot) return res.status(404).json({ message: 'Test not found' });

    const result = await Result.findOne({ orderTest: ot._id });
    if (!result) {
      return res.status(404).json({ message: 'No result saved for this test yet' });
    }
    if (result.status === 'final') {
      return res.status(409).json({ message: 'Result is already finalized' });
    }
    if (ot.status !== 'in_progress') {
      return res.status(409).json({ message: `Test is not in progress (status: ${ot.status})` });
    }

    if (!canWork(req, ot)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }
    if (isStale(req, result)) return res.status(409).json(STALE);

    const hasContent =
      (result.numericValues && result.numericValues.length > 0) ||
      (result.mixedValues && result.mixedValues.length > 0) ||
      (result.culture && result.culture.organism) ||
      result.descriptiveValue;
    if (!hasContent) {
      return res.status(400).json({ message: 'Cannot finalize an empty result' });
    }

    // A yes/no draft saved before flags existed gets its flag now
    const extra = {};
    if (result.descriptiveValue && !result.descriptiveFlag) {
      extra.descriptiveFlag = descriptiveFlagOf(await TestCatalog.findById(ot.test), result.descriptiveValue);
    }

    let partial = null;
    const type = ot.testSnapshot.templateType;
    if (type === 'numeric' || type === 'mixed') {
      const catalog = await TestCatalog.findById(ot.test);
      const params = (type === 'numeric' ? catalog?.parameters : catalog?.fields) || [];

      // A pick saved before the list changed (like 4-6 for pus cells) must be picked again
      if (type === 'mixed') {
        const old = (result.mixedValues || []).filter((v) => {
          const f = params.find((p) => p.name === v.name);
          return f && f.kind === 'choice' && !(f.options || []).includes(v.value);
        });
        if (old.length > 0) {
          return res.status(400).json({
            code: 'OLD_CHOICE',
            message: `No longer a choice, pick again and save: ${old.map((v) => `${v.name} (${v.value})`).join(', ')}`,
          });
        }
      }
      const key = type === 'numeric' ? 'numericValues' : 'mixedValues';
      const done = new Set((result[key] || []).map((n) => n.name));
      const missing = params.map((p) => p.name).filter((name) => !done.has(name));

      if (missing.length > 0 && req.body?.confirmPartial !== true) {
        return res.status(409).json({
          code: 'PARTIAL',
          missing,
          message: `${missing.length} parameter(s) are not filled in: ${missing.join(', ')}`,
        });
      }
      if (missing.length > 0) {
        // Keep catalog order, and remember where each skipped parameter goes
        const idx = new Map(params.map((p, i) => [p.name, i]));
        const at = (name) => idx.get(name) ?? params.length;
        const values = result.toObject()[key].sort((a, b) => at(a.name) - at(b.name));
        const notDone = params
          .map((p, i) => ({
            name: p.name,
            unit: p.unit,
            section: p.section,
            pos: values.filter((v) => at(v.name) < i).length,
          }))
          .filter((p) => !done.has(p.name));
        partial = { [key]: values, notDone };
      }
    }

    // Atomic: take the test only if it is still open by the same person.
    // A block or hand-over that came first wins, and nothing is written for it here.
    const claimed = await OrderTest.findOneAndUpdate(
      { _id: ot._id, status: 'in_progress', startedBy: ot.startedBy ?? null },
      { $set: { status: 'completed' } },
      { new: true }
    );
    if (!claimed) {
      return res.status(409).json({ message: 'This test was handed over or sent back to the queue. Reload the page.' });
    }

    const now = new Date();
    // Atomic: only the first click moves the result to 'final', and only if nobody saved in between
    const finalized = await Result.findOneAndUpdate(
      { _id: result._id, status: { $ne: 'final' }, __v: result.__v },
      {
        $set: { status: 'final', finalizedBy: req.user._id, finalizedAt: now, ...extra, ...partial },
        ...(partial ? {} : { $unset: { notDone: 1 } }),
        $push: { history: { action: 'finalized', by: req.user._id, at: now } },
        $inc: { __v: 1 },
      },
      { new: true }
    );
    if (!finalized) {
      await OrderTest.updateOne({ _id: ot._id, status: 'completed' }, { $set: { status: 'in_progress' } });
      await releaseIfBlocked(ot._id, ot.startedBy, req.user._id, new Date());
      const now2 = await Result.findById(result._id).select('status');
      if (now2?.status === 'final') return res.status(409).json({ message: 'Result is already finalized' });
      return res.status(409).json(STALE);
    }
    ot.status = claimed.status;

    let reportSubmitted = false;
    try {
      const outcome = await submitReport(ot.order, req.user._id);
      reportSubmitted = Boolean(outcome.report);
    } catch (e) {
      console.error('Auto report failed:', e.message);
    }

    res.json({ result: finalized, testStatus: ot.status, reportSubmitted });
  } catch (err) {
    next(err);
  }
};

export const reopenResult = async (req, res, next) => {
  try {
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) {
      return res.status(400).json({ message: 'A reason is required to reopen a result' });
    }

    const ot = await OrderTest.findById(req.params.orderTestId);
    if (!ot) return res.status(404).json({ message: 'Test not found' });

    const report = await Report.findOne({ order: ot.order });
    if (report && report.status !== 'rejected') {
      return res.status(409).json({
        message: `Cannot reopen: the report is already ${report.status.replace('_', ' ')}. The Super Admin must reject the report first.`,
      });
    }
    if (req.user.role === 'technician' && !report) {
      return res.status(403).json({
        message: 'Results can only be reopened after the report is rejected',
      });
    }

    const result = await Result.findOne({ orderTest: ot._id });
    if (!result || result.status !== 'final') {
      return res.status(409).json({ message: 'Only a finalized result can be reopened' });
    }

    const now = new Date();
    result.status = 'draft';
    result.finalizedBy = undefined;
    result.finalizedAt = undefined;
    result.history.push({ action: 'reopened', by: req.user._id, at: now, reason });
    await result.save();

    ot.status = 'in_progress';
    ot.startedBy = req.user._id;
    ot.startedAt = now;
    await ot.save();

    res.json({ result, testStatus: ot.status });
  } catch (err) {
    next(err);
  }
};

const NO_ANTIBIOTIC_ORGANISMS = ['no growth', 'normal flora'];

export const saveCultureDraft = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.orderTestId);
    if (!ot) return res.status(404).json({ message: 'Test not found' });

    if (ot.testSnapshot.templateType !== 'culture') {
      return res.status(400).json({ message: 'This route is for culture tests only' });
    }

    const existing = await Result.findOne({ orderTest: ot._id });
    if (existing && existing.status === 'final') {
      return res.status(409).json({ message: 'Result is finalized and locked' });
    }

    if (ot.status !== 'in_progress') {
      return res.status(409).json({ message: `Open the test first (status: ${ot.status})` });
    }

    if (!canWork(req, ot)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    if (isStale(req, existing)) return res.status(409).json(STALE);

    const { comment } = req.body;
    if (typeof req.body.organism !== 'string') {
      return res.status(400).json({ message: 'organism must be text' });
    }
    if (badComment(comment)) {
      return res.status(400).json({ message: 'comment must be text' });
    }
    const organism = req.body.organism.trim();
    const antibiotics = req.body.antibiotics ?? [];

    if (!organism) {
      return res.status(400).json({ message: 'organism is required (use "No growth" if nothing grew)' });
    }
    if (!Array.isArray(antibiotics)) {
      return res.status(400).json({ message: 'antibiotics must be a list' });
    }
    if (NO_ANTIBIOTIC_ORGANISMS.includes(organism.toLowerCase()) && antibiotics.length > 0) {
      return res.status(400).json({ message: `Antibiotics cannot be reported for "${organism}"` });
    }

    const seen = new Set();
    const cleaned = [];
    for (const a of antibiotics) {
      if (!a || typeof a !== 'object') {
        return res.status(400).json({ message: 'Each antibiotic needs a name and S, I or R' });
      }
      const name = typeof a.name === 'string' ? a.name.trim() : '';
      if (!name) {
        return res.status(400).json({ message: 'Every antibiotic needs a name' });
      }
      if (!['S', 'I', 'R'].includes(a.interpretation)) {
        return res.status(400).json({ message: `${name}: interpretation must be S, I or R` });
      }
      const key = name.toLowerCase();
      if (seen.has(key)) {
        return res.status(400).json({ message: `Antibiotic ${name} appears twice` });
      }
      seen.add(key);
      cleaned.push({ name, interpretation: a.interpretation });
    }

    const result = await saveOrCreate(req, ot, existing, {
      culture: { organism, antibiotics: cleaned },
      comment: typeof comment === 'string' ? comment.trim() : undefined,
    });
    res.json({ result });
  } catch (err) {
    if (err.name === 'VersionError' || err.code === 11000) return res.status(409).json(STALE);
    next(err);
  }
};

export const saveDescriptiveDraft = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.orderTestId);
    if (!ot) return res.status(404).json({ message: 'Test not found' });

    if (ot.testSnapshot.templateType !== 'descriptive') {
      return res.status(400).json({ message: 'This route is for descriptive tests only' });
    }

    const existing = await Result.findOne({ orderTest: ot._id });
    if (existing && existing.status === 'final') {
      return res.status(409).json({ message: 'Result is finalized and locked' });
    }

    if (ot.status !== 'in_progress') {
      return res.status(409).json({ message: `Open the test first (status: ${ot.status})` });
    }

    if (!canWork(req, ot)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    if (isStale(req, existing)) return res.status(409).json(STALE);

    if (badComment(req.body.comment)) {
      return res.status(400).json({ message: 'comment must be text' });
    }

    const catalog = await TestCatalog.findById(ot.test);
    const value = typeof req.body.value === 'string' ? req.body.value.trim() : '';

    if (!value) {
      return res.status(400).json({ message: 'value is required' });
    }
    if (!catalog.allowedValues.includes(value)) {
      return res.status(400).json({
        message: `value must be one of: ${catalog.allowedValues.join(', ')}`,
      });
    }

    const result = await saveOrCreate(req, ot, existing, {
      descriptiveValue: value,
      descriptiveFlag: descriptiveFlagOf(catalog, value),
      comment: typeof req.body.comment === 'string' ? req.body.comment.trim() : undefined,
    });
    res.json({ result });
  } catch (err) {
    if (err.name === 'VersionError' || err.code === 11000) return res.status(409).json(STALE);
    next(err);
  }
};

const MAX_TEXT = 200;

// What the reference column shows for a pick-from-list or text line
const choiceRef = (f) => f.refText || (f.normal && f.normal.length > 0 ? f.normal.join(', ') : undefined);

// Mixed tests (like urine routine): each line is a number, a pick from a list, or short text
export const saveMixedDraft = async (req, res, next) => {
  try {
    const ot = await OrderTest.findById(req.params.orderTestId);
    if (!ot) return res.status(404).json({ message: 'Test not found' });

    if (ot.testSnapshot.templateType !== 'mixed') {
      return res.status(400).json({ message: 'This route is for mixed tests only' });
    }

    const existing = await Result.findOne({ orderTest: ot._id });
    if (existing && existing.status === 'final') {
      return res.status(409).json({ message: 'Result is finalized and locked' });
    }

    if (ot.status !== 'in_progress') {
      return res.status(409).json({ message: `Open the test first (status: ${ot.status})` });
    }

    if (!canWork(req, ot)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    if (isStale(req, existing)) return res.status(409).json(STALE);

    const { values, comment } = req.body || {};
    if (!Array.isArray(values) || values.length === 0) {
      return res.status(400).json({ message: 'values must be a non-empty list' });
    }
    if (badComment(comment)) {
      return res.status(400).json({ message: 'comment must be text' });
    }

    const catalog = await TestCatalog.findById(ot.test);
    const fields = catalog?.fields || [];
    if (fields.length === 0) {
      return res.status(400).json({ message: 'No fields are configured for this test yet' });
    }

    const byName = new Map();
    for (const v of values) {
      if (!v || typeof v !== 'object' || typeof v.name !== 'string') {
        return res.status(400).json({ message: 'Each value needs a name and a value' });
      }
      const field = fields.find((f) => f.name === v.name);
      if (!field) {
        return res.status(400).json({ message: `Unknown field: ${v.name}` });
      }
      if (byName.has(v.name)) {
        return res.status(400).json({ message: `Field ${v.name} appears twice` });
      }

      const line = {
        name: field.name,
        section: field.section,
        kind: field.kind,
        unit: field.unit,
      };

      if (field.kind === 'number') {
        const num = parseNumber(v.value);
        if (num === null) {
          return res.status(400).json({ message: `Value for ${v.name} must be a number, like 12.5 or 0.5` });
        }
        if (num < 0 && !canBeNegative(field)) {
          return res.status(400).json({ message: `Value for ${v.name} cannot be negative` });
        }
        Object.assign(line, {
          value: String(num),
          num,
          refLow: field.refLow,
          refHigh: field.refHigh,
          refText: field.refText,
          flag: computeFlag(num, field.refLow, field.refHigh),
        });
      } else if (field.kind === 'choice') {
        const pick = typeof v.value === 'string' ? v.value.trim() : '';
        if (!(field.options || []).includes(pick)) {
          return res.status(400).json({
            message: `Value for ${v.name} must be one of: ${(field.options || []).join(', ')}`,
          });
        }
        const normal = field.normal || [];
        Object.assign(line, {
          value: pick,
          refText: choiceRef(field),
          flag: normal.length === 0 ? 'none' : normal.includes(pick) ? 'normal' : 'abnormal',
        });
      } else {
        const text = typeof v.value === 'string' ? v.value.trim().replace(/\s+/g, ' ') : '';
        if (!text) {
          return res.status(400).json({ message: `Value for ${v.name} must be text` });
        }
        if (text.length > MAX_TEXT) {
          return res.status(400).json({ message: `Keep ${v.name} to ${MAX_TEXT} characters or fewer` });
        }
        Object.assign(line, { value: text, refText: field.refText, flag: 'none' });
      }
      byName.set(v.name, line);
    }

    // Always kept in the catalog's order, so the report reads top to bottom
    const mixedValues = fields.filter((f) => byName.has(f.name)).map((f) => byName.get(f.name));

    const result = await saveOrCreate(req, ot, existing, {
      mixedValues,
      comment: typeof comment === 'string' ? comment.trim() : undefined,
    });
    res.json({ result });
  } catch (err) {
    if (err.name === 'VersionError' || err.code === 11000) return res.status(409).json(STALE);
    next(err);
  }
};
