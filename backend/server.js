const dotenv = require('dotenv');
dotenv.config();

const { initializeDatabase } = require('./config/db');
const { createApp } = require('./app');

const PORT = process.env.PORT || 5002;

async function start() {
  if (!process.env.API_ACCESS_TOKEN) {
    console.warn('API_ACCESS_TOKEN is not set: every /api request will be refused with 503.');
  }
  if (!process.env.CORS_ORIGIN) {
    console.warn('CORS_ORIGIN is not set: browsers on other origins (e.g. the Vercel app) cannot call the API.');
  }

  // Decide MySQL vs. local file BEFORE accepting requests, so early saves
  // don't land in the local file and later "disappear".
  await initializeDatabase();

  const app = createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

start();
