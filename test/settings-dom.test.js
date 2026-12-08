const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Сохранение настроек читает поля по id. Если разметка перестала их содержать,
// кнопка «Сохранить» падает с TypeError — именно это случилось с #ov-usage,
// когда экран Orange Visuals переписали на общий генератор.
const root = path.join(__dirname, '..');
const actions = fs.readFileSync(path.join(root, 'renderer/js/actions.js'), 'utf8');
const settingsSrc = fs.readFileSync(path.join(root, 'renderer/js/views/settings.js'), 'utf8');

function loadGenerator() {
  const win = {};
  const ctx = { window: win, document: { getElementById: () => null, querySelector: () => null } };
  win.EMB = win;
  vm.createContext(ctx);
  vm.runInContext(`var EMB = window.EMB;
    EMB.esc = s => String(s);
    EMB.t = (s, o) => String(s).replace(/\\{(\\w+)\\}/g, (m, k) => (o && o[k] != null ? o[k] : m));
    EMB.state = { keyCapture: null, settings: {} };
    EMB.glfwName = n => 'key' + n;
    EMB.icon = () => '';`, ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'renderer/js/orange-settings.js'), 'utf8'), ctx);
  const start = settingsSrc.indexOf('const sw = ');
  const end = settingsSrc.indexOf('EMB.views = EMB.views');
  vm.runInContext(`const t = EMB.t;\n${settingsSrc.slice(start, end)}\nEMB.html = EMB.ovSettingsHtml;`, ctx);
  return win.EMB;
}

test('все поля, которые читает сохранение настроек, есть в разметке', () => {
  const EMB = loadGenerator();
  const html = EMB.html(EMB.orange.defaults(), { version: '1.10.0', usageOn: true });
  // Поля лаунчера рисуются через sw('id', …): id возвращается шаблоном в кавычках
  // (id в шаблоне sw подставляется выражением, поэтому проверяем сам вызов)
  const markup = `${html}\n${settingsSrc}`;
  const save = actions.slice(actions.indexOf('async function saveSettings'), actions.indexOf('orangeVisuals: EMB.orange.readValues'));
  // Поля лаунчера рисует sw('id', …) — id попадает в разметку через шаблон
  const idsWanted = new Set([
    ...[...save.matchAll(/EMB\.\$\('#([\w-]+)'\)/g)].map(m => m[1]),
    ...[...actions.matchAll(/sw\('([\w-]+)'/g)].map(m => m[1]),
  ]);
  const ids = [...idsWanted];
  assert.ok(ids.length > 10, 'не нашли поля сохранения — разметка функций изменилась');
  const missing = ids.filter(id => !markup.includes(`id="${id}"`) && !markup.includes(`-${id}"`));
  // ov-ключи рисует генератор по карте настроек: они есть как id="ov-<ключ>"
  const reallyMissing = missing.filter(id => !new RegExp(`id="(ov-)?${id}"`).test(markup) && !settingsSrc.includes(`sw('${id}'`));
  assert.deepEqual(reallyMissing, [], 'полей нет в разметке: ' + reallyMissing.join(', '));
});

test('переключатель статистики присутствует и сохраняется', () => {
  const EMB = loadGenerator();
  const html = EMB.html(EMB.orange.defaults(), { version: '1.10.0', usageOn: false });
  assert.match(html, /id="ov-usage"/);
  assert.match(html, /data-act="open-stats-site"/);
  assert.match(actions, /usage: \{ telemetry: EMB\.\$\('#ov-usage'\)\.checked \}/);
});

test('каждая настройка из карты попадает в разметку уникальным id', () => {
  const EMB = loadGenerator();
  const html = EMB.html(EMB.orange.defaults(), { version: '1.10.0' });
  const keys = EMB.orange.SETTINGS.map(s => s.key).filter(k => k !== 'panelOrder');
  for (const key of keys) {
    const n = (html.match(new RegExp(`id="ov-${key}"`, 'g')) || []).length;
    assert.equal(n, 1, `${key}: найдено ${n} элементов с id="ov-${key}"`);
  }
});
