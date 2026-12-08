// Общие помощники серверных функций мини-сайта EMBER (Vercel).
//
// Сайт маленький: страница со счётчиками и форма обращений. Данные живут в
// Supabase, доступ к базе идёт только отсюда — ключи в браузер не попадают.
// SQL-функции (ember_stats, ember_submit_report, ...) объявлены в
// supabase/migrations и выполняют всю проверку входных данных сами.
const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://lbzngogvmvhpoyknbhvp.supabase.co')
  .replace(/\/+$/, '');
// Ключ сервиса читается при каждом вызове: в базе RLS включён, а RPC открыты
// только роли service_role, поэтому на Vercel нужен именно service-ключ.
const TIMEOUT_MS = 8000;

function serviceKey() {
  return process.env.SUPABASE_SERVICE_KEY || '';
}

function configured() {
  return Boolean(serviceKey());
}

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || '';
}

// Тело читаем с потолком: сайт принимает только небольшие JSON-объекты.
function readJson(req, limit = 8192) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('too large'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text.trim()) return resolve({});
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('bad json'), { status: 400 }));
          return;
        }
        resolve(parsed);
      } catch (_) {
        reject(Object.assign(new Error('bad json'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

// Вызов SQL-функции Supabase через PostgREST: POST /rest/v1/rpc/<name>.
async function rpc(name, args) {
  if (!configured()) {
    const err = new Error('supabase is not configured');
    err.status = 503;
    err.detail = 'SUPABASE_SERVICE_KEY is missing';
    throw err;
  }
  const key = serviceKey();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(args || {}),
      signal: controller.signal,
    });
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!response.ok) {
      const message = (data && (data.message || data.hint || data.error)) || `HTTP ${response.status}`;
      const err = new Error(String(message));
      err.status = response.status;
      err.detail = message;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// Единый разбор ошибок: наружу — короткий текст, без ключей и запросов.
function fail(res, err) {
  const status = err && err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  const message = (err && (err.detail || err.message)) || 'unknown error';
  json(res, status === 401 || status === 403 ? 503 : status, {
    error: status === 429 ? 'Слишком часто. Подождите немного и попробуйте снова.' : 'Сервис недоступен, попробуйте позже.',
    detail: String(message).slice(0, 200),
  });
}

module.exports = { SUPABASE_URL, configured, json, clientIp, readJson, rpc, fail };
