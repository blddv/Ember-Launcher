const test = require('node:test');
const assert = require('node:assert/strict');
const { createPresenceServer } = require('../presence-server/server');
const http = require('node:http');

const playerA = '11111111-1111-4111-8111-111111111111';
const playerB = '22222222-2222-4222-8222-222222222222';
const room = 'a'.repeat(64), room2 = 'b'.repeat(64);
const sessionA = '1'.repeat(64), sessionB = '2'.repeat(64);

async function setup(t, opts) {
  const server = createPresenceServer(opts);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  function request(body, { type = 'application/json', url = '/v1/presence', method = 'POST' } = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: server.address().port, path: url, method, headers: { 'content-type': type } }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(Buffer.concat(chunks).toString()) }));
      });
      req.on('error', reject);
      req.end(method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
    });
  }
  return request;
}

test('presence is scoped by server hash and only returns other players', async t => {
  const req = await setup(t);
  assert.deepEqual((await req({ room, player: playerA, session: sessionA })).body.players, []);
  assert.deepEqual((await req({ room: room2, player: playerB, session: sessionB })).body.players, []);
  assert.deepEqual((await req({ room, player: playerB, session: sessionB })).body.players, [playerA]);
  const r = await req({ room, player: playerA, session: sessionA });
  assert.deepEqual(r.body.players, [playerB]);
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.equal(JSON.stringify(r.body).includes(sessionB), false);
});

test('leases expire and an active session cannot be overwritten', async t => {
  let time = 1000;
  const req = await setup(t, { now: () => time, ttlMs: 5000 });
  assert.equal((await req({ room, player: playerA, session: sessionA })).status, 200);
  assert.equal((await req({ room, player: playerA, session: sessionB })).status, 409);
  time += 6000;
  assert.equal((await req({ room, player: playerA, session: sessionB })).status, 200);
  assert.deepEqual((await req({ room, player: playerB, session: sessionA })).body.players, [playerA]);
  time += 6000;
  assert.deepEqual((await req({ room, player: playerB, session: sessionA })).body.players, []);
});

test('presence rejects malformed, excessive, and unauthorized-format requests', async t => {
  const req = await setup(t, { maxRoom: 1 });
  assert.equal((await req('{}', { type: 'text/plain' })).status, 415);
  assert.equal((await req('{')).status, 400);
  assert.equal((await req({ room, player: 'invalid', session: sessionA })).status, 400);
  assert.equal((await req('x'.repeat(2049))).status, 413);
  assert.equal((await req({}, { method: 'GET' })).status, 404);
  assert.equal((await req({ room, player: playerA, session: sessionA })).status, 200);
  assert.equal((await req({ room, player: playerB, session: sessionB })).status, 503);
});

test('presence rate limit bounds repeated requests', async t => {
  const req = await setup(t, { rateLimit: 1 });
  const data = { room, player: playerA, session: sessionA };
  assert.equal((await req(data)).status, 200);
  assert.equal((await req(data)).status, 429);
});
