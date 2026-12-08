// Хранилище присутствия без HTTP: одна и та же логика работает и в отдельном
// Node-сервере (server.js), и в serverless-функции (api/presence.js на Vercel).
// Это НЕ система идентификации: UUID не проверяется, метку можно подделать.
const { timingSafeEqual } = require('node:crypto');

const ROOM = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const SESSION = /^[a-f0-9]{64}$/;
const MAX_BODY = 2048;

/**
 * Состояние релея. room -> player -> { session, expires }.
 * Без базы, без логов запросов и без ников.
 */
function createRelay({ now = Date.now, ttlMs = 90000, maxEntries = 10000, maxRoom = 200, rateLimit = 1200 } = {}) {
  const rooms = new Map();
  const rates = new Map();
  let entries = 0;
  let cleanupAt = 0;

  function expire(time) {
    for (const [room, players] of rooms) {
      for (const [id, entry] of players) {
        if (entry.expires <= time) { players.delete(id); entries--; }
      }
      if (!players.size) rooms.delete(room);
    }
    for (const [ip, rate] of rates) if (rate.until <= time) rates.delete(ip);
  }

  function checkRate(ip, time) {
    let rate = rates.get(ip);
    if (!rate) {
      if (rates.size >= 4096) return false;   // «busy»: limiter переполнен
      rate = { count: 0, until: time + 60000 };
      rates.set(ip, rate);
    }
    return ++rate.count <= rateLimit;
  }

  /**
   * Один запрос присутствия.
   * @returns {{status: number, body: object}} — ровно то, что отдаёт релей.
   */
  function handle({ ip = '', contentType = '', body = '', time = now() } = {}) {
    if (time >= cleanupAt) { expire(time); cleanupAt = time + 1000; }
    if (body && body.length > MAX_BODY) return { status: 413, body: { error: 'too large' } };
    if (!checkRate(ip, time)) return { status: 429, body: { error: 'rate limited' } };
    if (!/^application\/json(?:\s*;|$)/i.test(contentType || '')) return { status: 415, body: { error: 'json required' } };
    let data;
    try { data = JSON.parse(body || ''); } catch (_) { return { status: 400, body: { error: 'invalid json' } }; }
    if (!data || typeof data !== 'object' || typeof data.room !== 'string' || !ROOM.test(data.room) ||
        typeof data.player !== 'string' || !UUID.test(data.player) ||
        typeof data.session !== 'string' || !SESSION.test(data.session)) return { status: 400, body: { error: 'invalid request' } };
    const current = rooms.get(data.room);
    const existing = current && current.get(data.player);
    // Второй сеанс не перетирает активную аренду; личность при этом не проверяется.
    if (existing && !timingSafeEqual(Buffer.from(existing.session, 'hex'), Buffer.from(data.session, 'hex'))) {
      return { status: 409, body: { error: 'player already active' } };
    }
    if (!existing && (entries >= maxEntries || (current && current.size >= maxRoom))) return { status: 503, body: { error: 'busy' } };
    const players = current || new Map();
    if (!current) rooms.set(data.room, players);
    if (!existing) entries++;
    players.set(data.player, { session: data.session, expires: now() + ttlMs });
    return { status: 200, body: { players: [...players.keys()].filter(id => id !== data.player) } };
  }

  // Освобождение брошенных арен без запросов (в serverless таймера нет).
  function sweep() { expire(now()); }

  return { handle, sweep, rooms, rates };
}

module.exports = { createRelay, ROOM, UUID, SESSION, MAX_BODY };
