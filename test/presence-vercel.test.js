const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const handler = require('../api/presence');

// Мини-двойник запроса/ответа Vercel: функция читает поток тела и отвечает JSON.
function invoke({ method = 'POST', body = '', contentType = 'application/json', ip = '10.0.0.1' } = {}) {
  const req = {
    method,
    headers: { 'content-type': contentType, 'x-forwarded-for': ip },
    socket: { remoteAddress: ip },
    on(event, fn) { (this._h = this._h || {})[event] = fn; return this; },
  };
  const out = { headers: {} };
  const res = {
    setHeader(k, v) { out.headers[k.toLowerCase()] = v; },
    status(code) { out.status = code; return this; },
    json(payload) { out.body = payload; },
  };
  const done = handler(req, res);
  // Отдаём тело уже после того, как обработчик подписался на поток.
  setImmediate(() => {
    // На GET функция не читает тело — подписчиков потока может не быть.
    if (!req._h) return;
    if (req._h.data && body) req._h.data(Buffer.from(body));
    if (req._h.end) req._h.end();
  });
  return done.then(() => out);
}

const room = 'a'.repeat(64);
const player = '11111111-1111-4111-8111-111111111111';
const player2 = '22222222-2222-4222-8222-222222222222';
const session = '1'.repeat(64);

test('serverless relay answers /api/presence like the standalone server', async () => {
  const first = await invoke({ body: JSON.stringify({ room, player, session }) });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.players, []);
  assert.equal(first.headers['cache-control'], 'no-store');
  // Второй игрок видит первого в той же «комнате» (одинаковый адрес сервера).
  const second = await invoke({ body: JSON.stringify({ room, player: player2, session: '2'.repeat(64) }), ip: '10.0.0.2' });
  assert.equal(second.status, 200);
  assert.ok(second.body.players.includes(player));
});

test('serverless relay serves no pages and rejects bad requests', async () => {
  assert.equal((await invoke({ method: 'GET' })).status, 404);
  assert.equal((await invoke({ body: '{}', contentType: 'text/plain' })).status, 415);
  assert.equal((await invoke({ body: '{broken' })).status, 400);
  assert.equal((await invoke({ body: JSON.stringify({ room: 'x', player, session }) })).status, 400);
  assert.equal((await invoke({ body: 'x'.repeat(4096) })).status, 413);
});

test('vercel config keeps the relay function separate from the site pages', () => {
  const fs = require('node:fs');
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const dests = config.builds.map(b => b.src);
  assert.ok(dests.includes('api/*.js'));
  assert.ok(dests.includes('site/**'));
  // Адрес релея не менялся, но реализация переехала: общая память экземпляров через Redis.
  const presence = config.routes.find(r => r.src === '/api/presence');
  assert.equal(presence.dest, '/site/api/presence.js');
  assert.ok(dests.includes('site/api/*.js'));
  // Корень отдаёт страницу мини-сайта, а не функцию релея.
  assert.equal(config.routes.find(r => r.src === '/').dest, '/site/index.html');
  assert.ok(config.routes.some(r => r.src === '/api/stats' && r.dest === '/api/stats.js'));
  assert.ok(config.routes.some(r => r.src === '/api/heartbeat' && r.dest === '/api/heartbeat.js'));
  assert.ok(config.routes.some(r => r.src === '/api/reports' && r.dest === '/api/reports.js'));
});
