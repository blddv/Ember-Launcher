// Minimal, in-memory presence relay. Run behind a trusted HTTPS reverse proxy.
// This protocol is intentionally NOT an authentication or identity system.
const http = require('node:http');
const { timingSafeEqual } = require('node:crypto');

const ROOM = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const SESSION = /^[a-f0-9]{64}$/;

function createPresenceServer({ now = Date.now, ttlMs = 90000, maxEntries = 10000, maxRoom = 200, rateLimit = 1200 } = {}) {
  // room -> player -> { session, expires }. No database, request logging or nicknames.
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
  function reply(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify(body));
  }
  const server = http.createServer((req, res) => {
    const time = now();
    if (time >= cleanupAt) { expire(time); cleanupAt = time + 1000; }
    if (req.method !== 'POST' || req.url !== '/v1/presence') return reply(res, 404, { error: 'not found' });
    const ip = req.socket.remoteAddress || '';
    let rate = rates.get(ip);
    if (!rate) {
      if (rates.size >= 4096) return reply(res, 503, { error: 'busy' });
      rate = { count: 0, until: time + 60000 };
      rates.set(ip, rate);
    }
    if (++rate.count > rateLimit) return reply(res, 429, { error: 'rate limited' });
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return reply(res, 415, { error: 'json required' });
    const chunks = [];
    let size = 0, tooLarge = false;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 2048) {
        if (!tooLarge) { tooLarge = true; reply(res, 413, { error: 'too large' }); }
        chunks.length = 0;
      } else if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      let data;
      try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { return reply(res, 400, { error: 'invalid json' }); }
      if (!data || typeof data !== 'object' || typeof data.room !== 'string' || !ROOM.test(data.room) ||
          typeof data.player !== 'string' || !UUID.test(data.player) ||
          typeof data.session !== 'string' || !SESSION.test(data.session)) return reply(res, 400, { error: 'invalid request' });
      const current = rooms.get(data.room);
      const existing = current && current.get(data.player);
      // Prevent a second session from overwriting an active lease; this does NOT authenticate the player.
      if (existing && !timingSafeEqual(Buffer.from(existing.session, 'hex'), Buffer.from(data.session, 'hex'))) return reply(res, 409, { error: 'player already active' });
      if (!existing && (entries >= maxEntries || (current && current.size >= maxRoom))) return reply(res, 503, { error: 'busy' });
      const players = current || new Map();
      if (!current) rooms.set(data.room, players);
      if (!existing) entries++;
      players.set(data.player, { session: data.session, expires: now() + ttlMs });
      reply(res, 200, { players: [...players.keys()].filter(id => id !== data.player) });
    });
    req.on('error', () => { if (!res.headersSent) reply(res, 400, { error: 'request error' }); });
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  // Expire abandoned leases even when there are no more requests.
  const timer = setInterval(() => expire(now()), Math.min(ttlMs, 30000));
  timer.unref();
  server.on('close', () => clearInterval(timer));
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const host = process.env.HOST || '127.0.0.1';
  createPresenceServer().listen(port, host, () => console.log(`Presence relay listening on ${host}:${port}`));
}
module.exports = { createPresenceServer };
