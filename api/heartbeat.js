// POST /api/heartbeat — «лаунчер запущен» раз в две минуты.
//
// Тело: { instance: <стабильный id установки>, playing: bool, mod: bool,
//         platform: 'java' | 'horizon' | 'rustcraft' }.
// Instance — случайный идентификатор, созданный лаунчером; никаких аккаунтов,
// UUID игрока и адресов серверов сюда не попадает.
const { json, readJson, rpc, fail } = require('./_shared');

const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const PLATFORMS = new Set(['java', 'horizon', 'rustcraft']);

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return json(res, 405, { error: 'Только POST' });
  }
  try {
    const body = await readJson(req, 1024);
    const instance = String(body.instance || '').trim();
    if (!ID_RE.test(instance)) return json(res, 400, { error: 'Некорректный идентификатор' });
    const platform = PLATFORMS.has(body.platform) ? body.platform : 'java';
    await rpc('ember_heartbeat', {
      p_instance: instance,
      p_playing: body.playing === true,
      p_mod: body.mod === true,
      p_platform: platform,
    });
    return json(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
};
