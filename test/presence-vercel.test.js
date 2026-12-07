const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// Конфиг деплоя: один проект Vercel на страницу мини-сайта и функции /api/*.
// Само поведение релея проверяет test/site-presence.test.js.

test('vercel config builds the site page and keeps the relay under /api', () => {
  const root = path.join(__dirname, '..');
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  // Статика собирается своим скриптом в dist/: проект не зависит от автоопределения фреймворка.
  assert.equal(config.outputDirectory, 'dist');
  assert.equal(config.buildCommand, 'node scripts/build-site.js');
  assert.equal(config.installCommand, 'echo no-install');
  // Релей живёт в корневом api/ и доступен как /api/presence.
  assert.ok(fs.existsSync(path.join(root, 'api', 'presence.js')));
  // Корень отдаёт страницу функцией: статика на Vercel может не собраться, а функция — всегда.
  assert.ok(fs.existsSync(path.join(root, 'api', 'index.js')));
  assert.equal(config.rewrites.find(r => r.source === '/').destination, '/api/index');
});

test('site build writes the page into dist/', () => {
  const { execFileSync } = require('node:child_process');
  const root = path.join(__dirname, '..');
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build-site.js')], { stdio: 'pipe' });
  const built = fs.readFileSync(path.join(root, 'dist', 'index.html'), 'utf8');
  const source = require(path.join(root, 'api', 'index.js')).PAGE;
  assert.equal(built, source);
  assert.match(built, /\/api\/stats/);
});
