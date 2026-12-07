const test = require('node:test');
const assert = require('node:assert/strict');
const relay = require('../site/api/presence');

// Релей меток для проекта с сайтом: без Redis работает на памяти контейнера,
// с Redis (Vercel KV / Upstash) — общий для всех экземпляров функции.

const room = 'b'.repeat(64);
const p1 = '11111111-1111-4111-8111-111111111111';
const p2 = '22222222-2222-4222-8222-222222222222';

function invoke({ method = 'POST', body = '', contentType = 'application/json' } = {}) {
  const req = {
    method,
    headers: { 'content-type': contentType, 'x-forwarded-for': '198.51.100.9' },
    socket: { remoteAddress: '198.51.100.9' },
    on(event, fn) { (this._h = this._h || {})[event] = fn; return this; },
  };
  const out = { _headers: {}, statusCode: 0 };
  const res = {
    setHeader(k, v) { out._headers[k.toLowerCase()] = v; },
    end(payload) { out.statusCode = this.statusCode; out.body = payload ? JSON.parse(payload) : null; },
  };
  const done = relay(req, res);
  setImmediate(() => {
    if (!req._h) return;
    if (req._h.data && body) req._h.data(Buffer.from(body));
    if (req._h.end) req._h.end();
  });
  return done.then(() => out);
}

test('relay in memory: second player sees the first, codes match the standalone server', async () => {
  const first = await invoke({ body: JSON.stringify({ room, player: p1, session: '1'.repeat(64) }) });
  assert.equal(first.statusCode, 200);
  assert.deepEqual(first.body.players, []);
  assert.equal(first._headers['cache-control'], 'no-store');

  const second = await invoke({ body: JSON.stringify({ room, player: p2, session: '2'.repeat(64) }) });
  assert.equal(second.statusCode, 200);
  assert.ok(second.body.players.includes(p1));

  const clash = await invoke({ body: JSON.stringify({ room, player: p1, session: '3'.repeat(64) }) });
  assert.equal(clash.statusCode, 409);
});

test('relay rejects pages, wrong types, bad json and oversized bodies', async () => {
  assert.equal((await invoke({ method: 'GET' })).statusCode, 404);
  assert.equal((await invoke({ body: '{}', contentType: 'text/plain' })).statusCode, 415);
  assert.equal((await invoke({ body: '{broken' })).statusCode, 400);
  assert.equal((await invoke({ body: JSON.stringify({ room: 'x', player: p1, session: '1'.repeat(64) }) })).statusCode, 400);
  assert.equal((await invoke({ body: 'x'.repeat(4096) })).statusCode, 413);
});

test('kv config is read from Vercel KV or Upstash names and is optional', () => {
  const saved = { ...process.env };
  for (const key of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) delete process.env[key];
  assert.equal(relay.kvConfig(), null);
  process.env.KV_REST_API_URL = 'https://kv.example/';
  process.env.KV_REST_API_TOKEN = 't';
  assert.deepEqual(relay.kvConfig(), { url: 'https://kv.example', token: 't' });
  for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
  Object.assign(process.env, saved);
});
