// GET /api/stats — счётчики для страницы: сколько лаунчеров на связи,
// сколько сейчас играет и у скольких в игре включён Orange Visuals.
//
// Цифры считает SQL-функция ember_stats(): активным считается лаунчер,
// который присылал heartbeat за последние две минуты.
const { json, rpc, fail } = require('./_shared');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return json(res, 405, { error: 'Только GET' });
  }
  try {
    const data = await rpc('ember_stats', {});
    // Счётчики можно кэшировать на несколько секунд — это не приватные данные.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=30');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({
      launchers: Number(data && data.launchers) || 0,
      playing: Number(data && data.playing) || 0,
      withMod: Number(data && data.withMod) || 0,
      at: (data && data.at) || new Date().toISOString(),
    }));
  } catch (err) {
    fail(res, err);
  }
};
