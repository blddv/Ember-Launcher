// POST /api/presence — релей меток «у игрока тоже EMBER» для сборки на Vercel.
//
// Та же логика и те же коды ответов, что у presence-server/relay.js и
// api/presence.js: 200/400/404/409/413/415/429/503. Отличие одно: аренды
// хранятся не в памяти контейнера, а в Redis (Vercel KV / Upstash), поэтому
// работают все экземпляры функции сразу. Без переменных окружения функция
// честно откатывается на память процесса — этого хватает для проверки, но не
// для стабильной работы на нескольких экземплярах.
//
// Переменные окружения: KV_REST_API_URL + KV_REST_API_TOKEN (Vercel KV) или
// UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (Upstash).
const ROOM = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const SESSION = /^[a-f0-9]{64}$/;
const MAX_BODY = 2048;
const TTL_MS = 90000;
const MAX_ROOM = 200;
const RATE_LIMIT = 1200;

function kvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function redis(cfg, command) {
  const response = await fetch(cfg.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(4000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`kv ${response.status}: ${text.slice(0, 120)}`);
  const data = JSON.parse(text || '{}');
  if (data.error) throw new Error(String(data.error).slice(0, 120));
  return data.result;
}

// Запасной вариант без Redis: аренды в памяти «тёплого» контейнера.
const memory = new Map();
function memoryRooms(time) {
  for (const [room, players] of memory) {
    for (const [id, entry] of players) if (entry.expires <= time) players.delete(id);
    if (!players.size) memory.delete(room);
  }
}

function parse(contentType, body) {
  if (body && Buffer.byteLength(body) > MAX_BODY) return { error: 413 };
  if (!/^application\/json(?:\s*;|$)/i.test(contentType || '')) return { error: 415 };
  let data;
  try { data = JSON.parse(body || ''); } catch (_) { return { error: 400 }; }
  if (!data || typeof data !== 'object' ||
      typeof data.room !== 'string' || !ROOM.test(data.room) ||
      typeof data.player !== 'string' || !UUID.test(data.player) ||
      typeof data.session !== 'string' || !SESSION.test(data.session)) return { error: 400 };
  return { data };
}

async function handleWithRedis(cfg, data) {
  const roomKey = `ember:room:${data.room}`;
  const rateKey = `ember:rate:${data.room}`;
  const time = Date.now();

  // Все записи комнаты разом: и уборка протухших арен, и проверка занятости.
  const flat = await redis(cfg, ['HGETALL', roomKey]);
  const entries = [];
  for (let i = 0; flat && i + 1 < flat.length; i += 2) {
    let value;
    try { value = JSON.parse(flat[i + 1]); } catch (_) { continue; }
    entries.push({ player: flat[i], session: value.s, expires: Number(value.e) || 0 });
  }
  const alive = entries.filter(e => e.expires > time);
  const dead = entries.filter(e => e.expires <= time).map(e => e.player);
  if (dead.length) await redis(cfg, ['HDEL', roomKey, ...dead]);

  const existing = alive.find(e => e.player === data.player);
  // Второй сеанс не перетирает активную аренду; личность при этом не проверяется.
  if (existing && existing.session !== data.session) return { status: 409, body: { error: 'player already active' } };
  if (!existing && alive.length >= MAX_ROOM) return { status: 503, body: { error: 'busy' } };

  await redis(cfg, ['HSET', roomKey, data.player, JSON.stringify({ s: data.session, e: time + TTL_MS })]);
  await redis(cfg, ['EXPIRE', roomKey, 300]);

  // Простое ограничение по IP на комнату: не больше RATE_LIMIT запросов в минуту.
  try {
    const hits = await redis(cfg, ['INCR', rateKey]);
    if (hits === 1) await redis(cfg, ['EXPIRE', rateKey, 60]);
    if (Number(hits) > RATE_LIMIT) return { status: 429, body: { error: 'rate limited' } };
  } catch (_) { /* лимитер не должен ломать сам релей */ }

  return { status: 200, body: { players: alive.map(e => e.player).filter(id => id !== data.player) } };
}

function handleInMemory(data) {
  const time = Date.now();
  memoryRooms(time);
  const players = memory.get(data.room) || new Map();
  const existing = players.get(data.player);
  if (existing && existing.session !== data.session) return { status: 409, body: { error: 'player already active' } };
  if (!existing && players.size >= MAX_ROOM) return { status: 503, body: { error: 'busy' } };
  if (!memory.has(data.room)) memory.set(data.room, players);
  players.set(data.player, { session: data.session, expires: time + TTL_MS });
  return { status: 200, body: { players: [...players.keys()].filter(id => id !== data.player) } };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  const send = (status, payload) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };
  if (req.method !== 'POST') return send(404, { error: 'not found' });
  let body = '';
  try { body = await readBody(req); } catch (_) { return send(413, { error: 'too large' }); }
  const parsed = parse(req.headers['content-type'], body);
  if (parsed.error) return send(parsed.error, { error: parsed.error === 415 ? 'json required' : 'invalid request' });

  const cfg = kvConfig();
  try {
    const result = cfg ? await handleWithRedis(cfg, parsed.data) : handleInMemory(parsed.data);
    return send(result.status, result.body);
  } catch (_) {
    // Redis недоступен: не роняем метки совсем, отвечаем «занято».
    return send(503, { error: 'busy' });
  }
};

module.exports.ROOM = ROOM;
module.exports.UUID = UUID;
module.exports.SESSION = SESSION;
module.exports.MAX_BODY = MAX_BODY;
module.exports.handleInMemory = handleInMemory;
module.exports.kvConfig = kvConfig;
