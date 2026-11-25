const clean = (value) => {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      out[key] = clean(val);
    }
    return out;
  }
  return value;
};

export const sanitize = (req, res, next) => {
  if (req.body) req.body = clean(req.body);
  if (req.params) req.params = clean(req.params);

  for (const [key, val] of Object.entries(req.query || {})) {
    if (typeof val === 'object' || key.startsWith('$')) {
      return res.status(400).json({ message: 'Invalid query' });
    }
  }
  next();
};
