const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Мини-сайт EMBER: функции /api/stats, /api/heartbeat, /api/reports.
// База Supabase подменяется фейковым fetch — тесты проверяют валидацию,
// набор аргументов RPC и то, что наружу не уходят ключи.

const shared = require('../api/_shared');
const stats = require('../api/stats');
const heartbeat = require('../api/heartbeat');
const reports = require('../api/reports');

// Двойник ответа: коды и заголовки пишутся в res.statusCode/res._headers,
// тело разбирается из JSON.
function fakeRes() {
  const res = {
    statusCode: 0,
    _headers: {},
    setHeader(k, v) { this._headers[k.toLowerCase()] = v; },
    end(body) { this.body = body ? JSON.parse(body) : null; },
  };
  return res;
}

function fakeReq({ method = 'GET', url = '/', body = null } = {}) {
  const text = body == null ? '' : JSON.stringify(body);
  const handlers = {};
  const req = {
    method,
    url,
    headers: { 'x-forwarded-for': '203.0.113.7' },
    socket: { remoteAddress: '203.0.113.7' },
    on(event, fn) { handlers[event] = fn; return req; },
  };
  req._warm = () => {
    if (text) handlers.data(Buffer.from(text));
    handlers.end();
  };
  return req;
}

// Подменяем глобальный fetch и окружение Supabase на время одного теста.
// Обязательно await: подмена снимается только после работы функции.
async function withSupabase(respond, run) {
  const calls = [];
  const saved = { fetch: global.fetch, key: process.env.SUPABASE_SERVICE_KEY };
  global.fetch = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body || '{}'), headers: opts.headers });
    const result = respond(url, opts);
    return {
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      text: async () => JSON.stringify(result.body),
    };
  };
  process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
  try {
    return await run(calls);
  } finally {
    global.fetch = saved.fetch;
    if (saved.key === undefined) delete process.env.SUPABASE_SERVICE_KEY;
    else process.env.SUPABASE_SERVICE_KEY = saved.key;
  }
}

test('stats returns the counters from ember_stats and allows short caching', async () => {
  await withSupabase(() => ({ status: 200, body: { launchers: 7, playing: 3, withMod: 2, at: '2026-12-07T10:00:00Z' } }), async calls => {
    const res = fakeRes();
    await stats(fakeReq({ method: 'GET' }), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { launchers: 7, playing: 3, withMod: 2, at: '2026-12-07T10:00:00Z' });
    assert.match(res._headers['cache-control'], /s-maxage=10/);
    assert.ok(calls[0].url.endsWith('/rest/v1/rpc/ember_stats'));
    // Ключ уходит только в заголовках к Supabase, не в тело ответа.
    assert.equal(calls[0].headers.apikey, 'test-service-key');
    assert.doesNotMatch(JSON.stringify(res.body), /test-service-key/);
  });
});

test('stats hides upstream errors behind a short message', async () => {
  await withSupabase(() => ({ status: 500, body: { message: 'boom: secret detail' } }), async () => {
    const res = fakeRes();
    await stats(fakeReq({ method: 'GET' }), res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error, 'Сервис недоступен, попробуйте позже.');
    assert.ok(res.body.detail.length <= 200);
  });
});

test('stats without a service key says nothing about internals', async () => {
  const res = fakeRes();
  await stats(fakeReq({ method: 'GET' }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.detail, 'SUPABASE_SERVICE_KEY is missing');
});

test('stats rejects non-GET methods', async () => {
  const res = fakeRes();
  await stats(fakeReq({ method: 'POST' }), res);
  assert.equal(res.statusCode, 405);
});

test('heartbeat validates the install id and forwards the flags', async () => {
  await withSupabase(() => ({ status: 200, body: null }), async calls => {
    const req = fakeReq({ method: 'POST', body: { instance: 'abcdef01-2345-6789-abcd-ef0123456789', playing: true, mod: true, platform: 'horizon' } });
    const res = fakeRes();
    const done = heartbeat(req, res);
    req._warm();
    await done;
    assert.equal(res.statusCode, 200);
    assert.deepEqual(calls[0].body, { p_instance: 'abcdef01-2345-6789-abcd-ef0123456789', p_playing: true, p_mod: true, p_platform: 'horizon' });
  });
});

test('heartbeat rejects a bad id, unknown platform falls back to java, GET is not allowed', async () => {
  const bad = fakeRes();
  const badReq = fakeReq({ method: 'POST', body: { instance: 'x' } });
  const p1 = heartbeat(badReq, bad);
  badReq._warm();
  await p1;
  assert.equal(bad.statusCode, 400);

  const getRes = fakeRes();
  await heartbeat(fakeReq({ method: 'GET' }), getRes);
  assert.equal(getRes.statusCode, 405);

  await withSupabase(() => ({ status: 200, body: null }), async calls => {
    const req = fakeReq({ method: 'POST', body: { instance: 'zzzzzzzzzzzz', platform: 'n64' } });
    const res = fakeRes();
    const done = heartbeat(req, res);
    req._warm();
    await done;
    assert.equal(calls[0].body.p_platform, 'java');
    assert.equal(calls[0].body.p_playing, false);
  });
});

test('reports POST checks lengths before touching the database', async () => {
  const statuses = [];
  for (const body of [
    { client: 'short', title: 'Ошибка', body: 'Сборка не запускается, лог пустой' },
    { client: 'abcdef01-2345-6789-abcd-ef0123456789', title: 'ok', body: 'Сборка не запускается, лог пустой' },
    { client: 'abcdef01-2345-6789-abcd-ef0123456789', title: 'Ошибка', body: 'мало' },
  ]) {
    const req = fakeReq({ method: 'POST', body });
    const res = fakeRes();
    const done = reports(req, res);
    req._warm();
    await done;
    statuses.push(res.statusCode);
  }
  assert.deepEqual(statuses, [400, 400, 400]);
});

test('reports POST sends the sanitised payload to ember_submit_report', async () => {
  await withSupabase(() => ({ status: 200, body: { id: '11111111-1111-4111-8111-111111111111' } }), async calls => {
    const req = fakeReq({
      method: 'POST',
      body: {
        client: 'abcdef01-2345-6789-abcd-ef0123456789',
        title: '  Лаунчер падает  ',
        body: 'Падает при запуске 1.21.4, вот лог…',
        contact: 'discord: user#1',
        appVersion: '2.2.6A',
        os: 'Windows 11',
      },
    });
    const res = fakeRes();
    const done = reports(req, res);
    req._warm();
    await done;
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.id, '11111111-1111-4111-8111-111111111111');
    assert.ok(calls[0].url.endsWith('/rest/v1/rpc/ember_submit_report'));
    assert.equal(calls[0].body.p_title, '  Лаунчер падает');
    assert.equal(calls[0].body.p_contact, 'discord: user#1');
  });
});

test('reports GET returns only the caller reports', async () => {
  await withSupabase(() => ({ status: 200, body: [{ id: 'r1', title: 't', body: 'b', admin_reply: null }] }), async calls => {
    const res = fakeRes();
    await reports(fakeReq({ method: 'GET', url: '/api/reports?client=abcdef01-2345-6789-abcd-ef0123456789' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.reports.length, 1);
    assert.ok(calls[0].url.endsWith('/rest/v1/rpc/ember_my_reports'));
    assert.deepEqual(calls[0].body, { p_client: 'abcdef01-2345-6789-abcd-ef0123456789' });

    const badRes = fakeRes();
    await reports(fakeReq({ method: 'GET', url: '/api/reports?client=../etc' }), badRes);
    assert.equal(badRes.statusCode, 400);
  });
});

test('site page and shared helper exist and never ship the service key', () => {
  const root = path.join(__dirname, '..');
  const page = fs.readFileSync(path.join(root, 'site', 'index.html'), 'utf8');
  assert.match(page, /\/api\/stats/);
  assert.match(page, /\/api\/reports/);
  // Браузеру незачем знать ключи Supabase.
  assert.doesNotMatch(page, /SUPABASE|sb_secret|service_role/);
  assert.equal(typeof shared.rpc, 'function');
});
