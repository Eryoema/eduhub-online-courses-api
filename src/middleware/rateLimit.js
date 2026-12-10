// Қарапайым rate limiter (жадта): IP бойынша уақыт терезесіндегі сұраныстар саны → 429
const HttpError = require('../utils/HttpError');

module.exports = function rateLimit({ windowMs, max }) {
  const hits = new Map(); // ip -> { count, reset }
  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') return next();
    const now = Date.now();
    const entry = hits.get(req.ip);
    if (!entry || entry.reset <= now) {
      hits.set(req.ip, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return next(new HttpError(429, 'Сұраныстар тым көп. Біраз уақыттан кейін қайталаңыз'));
    }
    next();
  };
};
