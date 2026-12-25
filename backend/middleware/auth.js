const crypto = require('crypto');

// Shared-secret protection for the API. The saved proposals hold clients' names, venues and dates,
// so the API fails closed: every /api request must send API_ACCESS_TOKEN as
//   Authorization: Bearer <token>   (or the header  x-api-key: <token>),
// and if the server has no token configured, /api answers 503 instead of serving data to anyone.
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
  if (!expected) {
    return res.status(503).json({ error: 'The server is not configured: set API_ACCESS_TOKEN.' });
  }

  const provided = extractToken(req);
  if (provided && safeEqual(provided, expected)) return next();

  return res.status(401).json({ error: 'Access key required.' });
}

module.exports = { requireApiToken };
