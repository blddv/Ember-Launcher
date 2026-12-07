// GET / — страница мини-сайта EMBER (счётчики и обращения).
//
// Разметка лежит в site/page.js: её же выгружает scripts/build-site.js в dist/.
// Так страница одинаково доступна и как функция, и как статика.
const page = require('../site/page');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.statusCode = 405;
    return res.end();
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.end(req.method === 'HEAD' ? undefined : page);
};
