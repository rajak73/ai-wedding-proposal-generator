const crypto = require('crypto');

// Optional shared-secret protection for the API.
//
// When API_ACCESS_TOKEN is set, every /api request must send it as
//   Authorization: Bearer <token>   (or the header  x-api-key: <token>).
// When it is NOT set, the API stays open exactly as before (a warning is
// logged at startup), so existing deployments keep working until the owner
// opts in.
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  const apiKey = req.headers['x-api-key'];
  return typeof apiKey === 'string' ? apiKey.trim() : '';
}

function requireApiToken(req, res, next) {
  const expected = process.env.API_ACCESS_TOKEN;
  if (!expected) return next();

  const provided = extractToken(req);
  if (provided && safeEqual(provided, expected)) return next();

  return res.status(401).json({ error: 'Access key required.' });
}

module.exports = { requireApiToken };
