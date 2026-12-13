import jwt from 'jsonwebtoken';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const WINDOW = 15 * 60 * 1000;
const num = (v, d) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);
// A whole lab often shares one internet address, so logged-in requests are counted per user, not per address
const USER_MAX = num(process.env.RATE_LIMIT_USER_MAX, 1000);
const IP_MAX = num(process.env.RATE_LIMIT_IP_MAX, 300);

// The user id from a valid token, or null. A made-up or expired token counts as no token.
const userFrom = (req) => {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), process.env.JWT_SECRET).id || null;
  } catch {
    return null;
  }
};

const tooMany = (what) => (req, res, next, options) =>
  res.status(options.statusCode).json({
    code: 'RATE_LIMIT',
    message: `${what} Please wait ${Math.max(1, Math.ceil((req.rateLimit.resetTime - Date.now()) / 60000))} minute(s) and try again.`,
  });

export const apiLimiter = rateLimit({
  windowMs: WINDOW,
  limit: (req) => (userFrom(req) ? USER_MAX : IP_MAX),
  keyGenerator: (req) => {
    const id = userFrom(req);
    return id ? `user:${id}` : `ip:${ipKeyGenerator(req.ip)}`;
  },
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany('Too many requests.'),
});

// Failed logins: counted per address and email, so one person's typos don't lock out the whole lab,
// plus a higher limit per address against someone trying many accounts.
const email = (req) => String(req.body?.email || '').trim().toLowerCase().slice(0, 200);
export const loginLimiters = [
  rateLimit({
    windowMs: WINDOW,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${email(req)}`,
    handler: tooMany('Too many failed login attempts for this account.'),
  }),
  rateLimit({
    windowMs: WINDOW,
    limit: 50,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => ipKeyGenerator(req.ip),
    handler: tooMany('Too many failed login attempts from this network.'),
  }),
];
