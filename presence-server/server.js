// Отдельный Node-сервер релея присутствия (для своего хоста, за HTTPS-прокси).
// Та же логика, что у serverless-функции на Vercel (api/presence.js в корне репозитория),
// лежит в relay.js — поведение и ответы совпадают.
const http = require('node:http');
const { createRelay } = require('./relay');

function createPresenceServer(opts = {}) {
  const relay = createRelay(opts);
  function reply(res, status, body) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(JSON.stringify(body));
  }
  const server = http.createServer((req, res) => {
    // /api/presence — тот же путь, что у serverless-функции на Vercel.
    if (req.method !== 'POST' || (req.url !== '/v1/presence' && req.url !== '/api/presence')) {
      return reply(res, 404, { error: 'not found' });
    }
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 2048) {
        tooLarge = true;
        chunks.length = 0;
      } else if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return reply(res, 413, { error: 'too large' });
      const result = relay.handle({
        ip: req.socket.remoteAddress || '',
        contentType: req.headers['content-type'] || '',
        body: Buffer.concat(chunks).toString('utf8'),
      });
      reply(res, result.status, result.body);
    });
    req.on('error', () => { if (!res.headersSent) reply(res, 400, { error: 'request error' }); });
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  // Освобождаем брошенные аренды, даже когда запросов больше нет.
  const timer = setInterval(() => relay.sweep(), Math.min(opts.ttlMs || 90000, 30000));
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
