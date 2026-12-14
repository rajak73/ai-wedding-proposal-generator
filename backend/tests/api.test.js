const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Local JSON DB in a temp dir; MySQL is never contacted.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proposals-test-'));
process.env.LOCAL_DB_PATH = path.join(tmpDir, 'db.json');
process.env.USE_LOCAL_DB = 'true';

// Replace the Groq call so tests never hit the network.
const groqPath = require.resolve('../services/groqService');
const groqCalls = [];
let groqImpl = async (input) => ({
  introduction: `Hello ${input.coupleNames}`,
  coveragePlan: 'Plan',
  whatToExpect: 'Expect',
  preWeddingConcept: 'Concept'
});
require.cache[groqPath] = {
  id: groqPath,
  filename: groqPath,
  loaded: true,
  exports: { generateProposalWithGroq: (input) => { groqCalls.push(input); return groqImpl(input); } }
};

const { createApp } = require('../app');
const { generateLimiter, apiLimiter } = require('../middleware/rateLimit');

let server;
let base;

const call = (method, url, body, headers = {}) =>
  fetch(`${base}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
  });

const validBody = {
  coupleNames: 'Asha & Ravi',
  weddingDate: '2027-02-14',
  venue: 'Taj Falaknuma',
  city: 'Hyderabad',
  events: ['Haldi', 'Wedding'],
  packageType: 'Premium',
  specialRequests: 'Drone shots',
  theme: 'dark'
};
const proposal = { introduction: 'Hi', coveragePlan: 'Plan', whatToExpect: 'Album', preWeddingConcept: 'Beach' };

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

beforeEach(() => {
  delete process.env.API_ACCESS_TOKEN;
  generateLimiter.reset();
  apiLimiter.reset();
  groqCalls.length = 0;
  fs.rmSync(process.env.LOCAL_DB_PATH, { force: true });
});

describe('input validation (400 instead of a hanging request)', () => {
  test('non-string coupleNames on save -> 400', async () => {
    const res = await call('POST', '/api/proposals', { ...validBody, coupleNames: { a: 1 }, proposal });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /coupleNames/);
  });

  test('non-string venue/city on generate -> 400 and Groq is not called', async () => {
    for (const bad of [{ venue: 42 }, { city: ['x'] }, { events: 'Haldi' }, { events: [1, 2] }, { theme: 'neon' }]) {
      const res = await call('POST', '/api/generate', { ...validBody, ...bad });
      assert.equal(res.status, 400, JSON.stringify(bad));
    }
    assert.equal(groqCalls.length, 0);
  });

  test('over-long fields -> 400', async () => {
    const res = await call('POST', '/api/generate', { ...validBody, specialRequests: 'x'.repeat(2001) });
    assert.equal(res.status, 400);
  });

  test('missing or malformed proposal content on save -> 400', async () => {
    assert.equal((await call('POST', '/api/proposals', { ...validBody })).status, 400);
    assert.equal((await call('POST', '/api/proposals', { ...validBody, proposal: 'text' })).status, 400);
    assert.equal((await call('POST', '/api/proposals', { ...validBody, proposal: { introduction: 5 } })).status, 400);
  });

  test('malformed JSON -> 400 JSON error', async () => {
    const res = await call('POST', '/api/proposals', '{nope');
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'Malformed JSON body.' });
  });
});

describe('generate', () => {
  test('passes validated input to Groq', async () => {
    const res = await call('POST', '/api/generate', validBody);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).introduction, 'Hello Asha & Ravi');
    assert.equal(groqCalls[0].city, 'Hyderabad');
  });

  test('does not leak upstream error text', async () => {
    groqImpl = async () => { throw new Error('Groq API returned HTTP 401: invalid key gsk_secret'); };
    const res = await call('POST', '/api/generate', validBody);
    const body = await res.json();
    assert.equal(res.status, 502);
    assert.ok(!JSON.stringify(body).includes('gsk_secret'));
    groqImpl = async (input) => ({ introduction: `Hello ${input.coupleNames}`, coveragePlan: '', whatToExpect: '', preWeddingConcept: '' });
  });

  test('is rate limited per IP', async () => {
    const max = 20;
    for (let i = 0; i < max; i++) {
      assert.equal((await call('POST', '/api/generate', validBody)).status, 200);
    }
    assert.equal((await call('POST', '/api/generate', validBody)).status, 429);
  });
});

describe('save and list (local JSON DB)', () => {
  test('saves with unique ids and lists newest first', async () => {
    const saves = await Promise.all(
      Array.from({ length: 10 }, (_, i) => call('POST', '/api/proposals', { ...validBody, coupleNames: `Couple ${i}`, proposal }))
    );
    assert.ok(saves.every((r) => r.status === 201));
    const ids = new Set((await Promise.all(saves.map((r) => r.json()))).map((p) => p.id));
    assert.equal(ids.size, 10, 'ids must be unique even for same-millisecond saves');

    // Concurrent saves must not overwrite each other in the JSON file
    const list = await (await call('GET', '/api/proposals')).json();
    assert.equal(list.length, 10);
    assert.deepEqual(list[0].proposal, proposal);
  });

  test('analytics reflect saved proposals', async () => {
    await call('POST', '/api/proposals', { ...validBody, proposal });
    const stats = await (await call('GET', '/api/analytics')).json();
    assert.equal(stats.totalProposals, 1);
    assert.equal(stats.mostPopularCity, 'Hyderabad');
  });
});

describe('optional access token', () => {
  test('open when API_ACCESS_TOKEN is not set (backwards compatible)', async () => {
    assert.equal((await call('GET', '/api/proposals')).status, 200);
  });

  test('when set, requests without the token get 401 and with it succeed', async () => {
    process.env.API_ACCESS_TOKEN = 'studio-key-123';
    assert.equal((await call('GET', '/api/proposals')).status, 401);
    assert.equal((await call('POST', '/api/generate', validBody)).status, 401);
    assert.equal(groqCalls.length, 0);
    assert.equal((await call('GET', '/api/proposals', undefined, { Authorization: 'Bearer wrong' })).status, 401);
    assert.equal((await call('GET', '/api/proposals', undefined, { Authorization: 'Bearer studio-key-123' })).status, 200);
    assert.equal((await call('GET', '/api/analytics', undefined, { 'x-api-key': 'studio-key-123' })).status, 200);
  });
});
