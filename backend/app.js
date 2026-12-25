const express = require('express');
const cors = require('cors');

const { isMySQLEnabled } = require('./config/db');
const proposalRoutes = require('./routes/proposalRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const { requireApiToken } = require('./middleware/auth');
const { apiLimiter } = require('./middleware/rateLimit');

// CORS_ORIGIN: comma-separated list of allowed frontend origins.
// Unset = no cross-origin access (same-origin callers, such as the Vercel /api rewrite, still work).
function corsOptions() {
  const origins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return { origin: origins.length ? origins : false };
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render/Vercel proxy: rate limit by the real client IP

  app.use(cors(corsOptions()));
  app.use(express.json({ limit: '200kb' }));

  app.get('/', (req, res) => {
    res.json({
      message: 'thereelshoot backend is running',
      aiProvider: 'Groq',
      mysqlEnabled: isMySQLEnabled()
    });
  });

  app.use('/api', apiLimiter, requireApiToken);
  app.use('/api', proposalRoutes);
  app.use('/api', analyticsRoutes);

  // JSON errors (e.g. malformed JSON body) instead of Express's HTML page
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON body.' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large.' });
    }
    console.error('Unhandled error:', err.message);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

module.exports = { createApp };
