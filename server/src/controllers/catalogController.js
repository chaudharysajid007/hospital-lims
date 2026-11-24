import TestCatalog from '../models/TestCatalog.js';
import CultureOption, { OPTION_KINDS } from '../models/CultureOption.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listTests = async (req, res, next) => {
  try {
    const filter = { isActive: true };
    if (req.query.department) filter.department = req.query.department;

    const tests = await TestCatalog.find(filter).sort({ department: 1, name: 1 });
    res.json({ tests });
  } catch (err) {
    next(err);
  }
};

export const searchOptions = async (req, res, next) => {
  try {
    const { kind } = req.query;
    const q = (req.query.q || '').trim();

    if (!OPTION_KINDS.includes(kind)) {
      return res.status(400).json({ message: `kind must be one of: ${OPTION_KINDS.join(', ')}` });
    }

    const filter = { kind, isActive: true };
    if (q) filter.name = new RegExp(escapeRegex(q), 'i');

    const options = await CultureOption.find(filter).sort({ name: 1 }).limit(10);
    res.json({ options });
  } catch (err) {
    next(err);
  }
};
