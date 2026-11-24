import Result from '../models/Result.js';
import OrderTest from '../models/OrderTest.js';
import Order from '../models/Order.js';
import TestCatalog from '../models/TestCatalog.js';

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

    const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
    if (!isAdmin && String(ot.startedBy) !== String(req.user._id)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    const { values, comment } = req.body;
    if (!Array.isArray(values) || values.length === 0) {
      return res.status(400).json({ message: 'values must be a non-empty list' });
    }

    const catalog = await TestCatalog.findById(ot.test);
    if (!catalog || catalog.parameters.length === 0) {
      return res.status(400).json({ message: 'No parameters are configured for this test yet' });
    }

    const order = await Order.findById(ot.order).populate('patient', 'gender');
    const gender = order.patient.gender;

    const seen = new Set();
    const numericValues = [];

    for (const v of values) {
      const param = catalog.parameters.find((p) => p.name === v.name);
      if (!param) {
        return res.status(400).json({ message: `Unknown parameter: ${v.name}` });
      }
      if (seen.has(v.name)) {
        return res.status(400).json({ message: `Parameter ${v.name} appears twice` });
      }
      seen.add(v.name);

      const num = Number(v.value);
      if (v.value === '' || v.value === null || v.value === undefined || Number.isNaN(num)) {
        return res.status(400).json({ message: `Value for ${v.name} must be a number` });
      }

      const { low, high } = pickRange(param, gender);
      numericValues.push({
        name: param.name,
        unit: param.unit,
        value: num,
        refLow: low,
        refHigh: high,
        flag: computeFlag(num, low, high),
      });
    }

    const entry = { action: 'saved', by: req.user._id, at: new Date() };
    let result;

    if (existing) {
      existing.numericValues = numericValues;
      existing.comment = comment;
      existing.history.push(entry);
      result = await existing.save();
    } else {
      result = await Result.create({
        orderTest: ot._id,
        order: ot.order,
        testSnapshot: {
          code: ot.testSnapshot.code,
          name: ot.testSnapshot.name,
          templateType: ot.testSnapshot.templateType,
        },
        numericValues,
        comment,
        enteredBy: req.user._id,
        history: [entry],
      });
    }

    res.json({ result });
  } catch (err) {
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

    const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
    if (!isAdmin && String(ot.startedBy) !== String(req.user._id)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    const hasContent =
      (result.numericValues && result.numericValues.length > 0) ||
      (result.culture && result.culture.organism) ||
      result.descriptiveValue;
    if (!hasContent) {
      return res.status(400).json({ message: 'Cannot finalize an empty result' });
    }

    const now = new Date();
    result.status = 'final';
    result.finalizedBy = req.user._id;
    result.finalizedAt = now;
    result.history.push({ action: 'finalized', by: req.user._id, at: now });
    await result.save();

    ot.status = 'completed';
    await ot.save();

    res.json({ result, testStatus: ot.status });
  } catch (err) {
    next(err);
  }
};

export const reopenResult = async (req, res, next) => {
  try {
    const reason = (req.body.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ message: 'A reason is required to reopen a result' });
    }

    const ot = await OrderTest.findById(req.params.orderTestId);
    if (!ot) return res.status(404).json({ message: 'Test not found' });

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

    const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
    if (!isAdmin && String(ot.startedBy) !== String(req.user._id)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    const organism = (req.body.organism || '').trim();
    const comment = req.body.comment;
    const antibiotics = req.body.antibiotics || [];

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
      const name = String(a.name || '').trim();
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

    const entry = { action: 'saved', by: req.user._id, at: new Date() };
    let result;

    if (existing) {
      existing.culture = { organism, antibiotics: cleaned };
      existing.comment = comment;
      existing.history.push(entry);
      result = await existing.save();
    } else {
      result = await Result.create({
        orderTest: ot._id,
        order: ot.order,
        testSnapshot: {
          code: ot.testSnapshot.code,
          name: ot.testSnapshot.name,
          templateType: ot.testSnapshot.templateType,
        },
        culture: { organism, antibiotics: cleaned },
        comment,
        enteredBy: req.user._id,
        history: [entry],
      });
    }

    res.json({ result });
  } catch (err) {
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

    const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
    if (!isAdmin && String(ot.startedBy) !== String(req.user._id)) {
      return res.status(403).json({ message: 'This test was opened by another user' });
    }

    const catalog = await TestCatalog.findById(ot.test);
    const value = String(req.body.value || '').trim();

    if (!value) {
      return res.status(400).json({ message: 'value is required' });
    }
    if (!catalog.allowedValues.includes(value)) {
      return res.status(400).json({
        message: `value must be one of: ${catalog.allowedValues.join(', ')}`,
      });
    }

    const comment = req.body.comment;
    const entry = { action: 'saved', by: req.user._id, at: new Date() };
    let result;

    if (existing) {
      existing.descriptiveValue = value;
      existing.comment = comment;
      existing.history.push(entry);
      result = await existing.save();
    } else {
      result = await Result.create({
        orderTest: ot._id,
        order: ot.order,
        testSnapshot: {
          code: ot.testSnapshot.code,
          name: ot.testSnapshot.name,
          templateType: ot.testSnapshot.templateType,
        },
        descriptiveValue: value,
        comment,
        enteredBy: req.user._id,
        history: [entry],
      });
    }

    res.json({ result });
  } catch (err) {
    next(err);
  }
};