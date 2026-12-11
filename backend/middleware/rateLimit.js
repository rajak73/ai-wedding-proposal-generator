// Minimal in-memory, fixed-window rate limiter (no extra dependency).
// Fine for a single instance; use a shared store if you run several.
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();

  const limiter = (req, res, next) => {
    const now = Date.now();
    const key = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    let entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: message });
    }

    if (hits.size > 10000) {
      for (const [k, v] of hits) if (now >= v.resetAt) hits.delete(k);
    }
    return next();
  };

  limiter.reset = () => hits.clear();
  return limiter;
}

const intFromEnv = (name, fallback) => {
  const n = parseInt(process.env[name], 10);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

// Each /generate call spends Groq quota, so it gets a tight per-IP limit.
const generateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: intFromEnv('GENERATE_RATE_LIMIT_PER_HOUR', 20),
  message: 'Too many proposals generated from this network. Please try again later.'
});

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: intFromEnv('API_RATE_LIMIT_PER_15_MIN', 300),
  message: 'Too many requests. Please slow down.'
});

module.exports = { createRateLimiter, generateLimiter, apiLimiter };
