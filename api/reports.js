// /api/reports — обращения с сайта.
//
// POST: отправить обращение { client, title, body, contact, appVersion, os }.
// GET:  свои обращения ?client=<id> — до ответа админа и ещё двое суток после.
//
// Ответ администратора пишется прямо в базу (ember_reports.admin_reply), и
// после этого обращение живёт ровно двое суток: ember_my_reports его уже не
// покажет, а ember_cleanup_reports удалит.
const { json, readJson, rpc, fail } = require('./_shared');

const CLIENT_RE = /^[A-Za-z0-9-]{8,64}$/;

function clean(value, max) {
  return String(value == null ? '' : value).replace(/\s+$/g, '').slice(0, max);
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    try {
      const body = await readJson(req, 8192);
      const client = String(body.client || '').trim();
      if (!CLIENT_RE.test(client)) return json(res, 400, { error: 'Некорректный идентификатор клиента' });
      const title = clean(body.title, 120);
      const text = clean(body.body, 4000);
      if (title.trim().length < 3) return json(res, 400, { error: 'Заголовок: минимум 3 символа' });
      if (text.trim().length < 10) return json(res, 400, { error: 'Описание: минимум 10 символов' });
      const result = await rpc('ember_submit_report', {
        p_client: client,
        p_title: title,
        p_body: text,
        p_contact: clean(body.contact, 190),
        p_app_version: clean(body.appVersion, 40),
        p_os: clean(body.os, 60),
      });
      return json(res, 201, { ok: true, id: (result && result.id) || null });
    } catch (err) {
      return fail(res, err);
    }
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    try {
      const url = new URL(req.url, 'http://localhost');
      const client = String(url.searchParams.get('client') || '').trim();
      if (!CLIENT_RE.test(client)) return json(res, 400, { error: 'Некорректный идентификатор клиента' });
      const rows = await rpc('ember_my_reports', { p_client: client });
      return json(res, 200, { reports: Array.isArray(rows) ? rows : [] });
    } catch (err) {
      return fail(res, err);
    }
  }

  res.setHeader('Allow', 'GET, HEAD, POST');
  return json(res, 405, { error: 'Только GET и POST' });
};
