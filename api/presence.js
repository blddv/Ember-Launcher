// Serverless-функция релея присутствия EMBER для Vercel.
//
// Зачем: лаунчер и мод обмениваются метками «у игрока тоже EMBER» через
// собственный релей. Это серверная часть, а не сайт: функция отвечает только
// на POST /api/presence и не отдаёт никаких страниц.
//
// Деплой: корень репозитория как проект Vercel, без сборки (Framework: Other).
// Получится https://<проект>.vercel.app/api/presence — этот адрес вписывается
// в настройках лаунчера как «HTTPS-адрес сервиса меток».
//
// Важная особенность serverless: экземпляров функции может быть несколько и
// память между запросами не гарантируется. Для маленькой компании игроков этого
// достаточно; для стабильной работы на многих серверах запускайте
// presence-server/server.js на постоянном хосте (та же логика в relay.js).
const { createRelay } = require('../presence-server/relay');

// Экземпляр живёт, пока живёт «тёплый» контейнер функции.
const relay = createRelay();

// Простое ограничение по IP: у Vercel настоящий адрес приходит в x-forwarded-for.
function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || '';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 2048) { reject(Object.assign(new Error('too large'), { status: 413 })); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

module.exports = async function presence(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Разрешаем только POST: страниц у сервиса нет.
  if (req.method !== 'POST') {
    res.status(404).json({ error: 'not found' });
    return;
  }
  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    res.status(error.status || 400).json({ error: error.status === 413 ? 'too large' : 'request error' });
    return;
  }
  const result = relay.handle({
    ip: clientIp(req),
    contentType: req.headers['content-type'] || '',
    // Vercel сам разбирает JSON, если объявлен content-type: берём исходный текст, если он есть.
    body,
  });
  res.status(result.status).json(result.body);
};
