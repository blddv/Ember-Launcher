const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('all scripts load in the same page and render without waiting for the network', async () => {
  const root = path.join(__dirname, '../renderer');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(x => x[1]);
  const elements = {};
  for (const id of ['app', 'sidebar-foot', 'view', 'busy', 'home-progress']) {
    elements[id] = { innerHTML: '', textContent: '', dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, scrollTop: 0 };
  }
  const document = {
    documentElement: { lang: '' }, body: { classList: { add() {}, toggle() {} } },
    addEventListener() {}, querySelector: s => elements[s.replace(/^#/, '')] || null,
    querySelectorAll: () => [], getElementById: id => elements[id] || null,
  };
  const never = new Promise(() => {});
  const ember = {
    info: async () => ({ language: 'ru', version: 'test', windowDrag: 'native' }),
    settings: { get: async () => ({ ram: 4096, perf: { preset: 'standard' }, orangeVisuals: {}, animations: true }) },
    accounts: { list: async () => ({ accounts: [], selected: null }) },
    instances: { list: async () => ({ list: [], selected: null, runningId: null }) },
    game: { status: async () => ({ running: false }) },
    music: { folder: () => never }, versions: () => never, rust: { info: () => never },
    on() {},
  };
  const global = { document, ember, setTimeout, clearTimeout, URL, console, addEventListener() {} };
  global.window = global;
  const context = vm.createContext(global);
  for (const script of scripts) vm.runInContext(fs.readFileSync(path.join(root, script), 'utf8'), context, { filename: script });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(elements.app.innerHTML, /EMBER/);
  assert.match(elements.view.innerHTML, /Создайте первую сборку/);
  assert.equal(global.EMB.i18n.names.ru, 'Русский');
  assert.equal(global.EMB.state.settings.ram, 4096);
  // Вкладки в панели — 6 штук; rust вырезан из навигации, но его логика и вид остаются.
  assert.equal(global.EMB.navIds().join(','), 'home,instances,mods,screens,account,settings');
  assert.equal(global.EMB.FEATURES.rust, false);
  for (const name of ['home', 'instances', 'mods', 'screens', 'account', 'settings', 'rust']) {
    assert.equal(typeof global.EMB.views[name](), 'string', `${name} must render`);
  }
  // Прямой переход на вырезанную вкладку не открывает её пустым экраном.
  global.EMB.setView('rust');
  assert.equal(global.EMB.state.view, 'home');
  global.EMB.state.modal = { type: 'new', platform: 'java', name: '', version: '', loader: 'fabric', loaderVersion: '', snap: false };
  global.EMB.state.coverSearch = global.EMB.modals.newCoverSearch('ni-pick-result');
  assert.match(global.EMB.modals.modalNewInstance(), /ni-version-wrap/);
  global.EMB.i18n.setLang('en', false);
  assert.match(global.EMB.views.settings(), /Standard/);
  assert.match(global.EMB.views.mods(), /Mods/);
  assert.match(global.EMB.modals.paletteItems().map(x => x.label).join('|'), /Home/);
  global.EMB.i18n.setLang('ru', false);
  assert.equal(global.EMB.t('Метки игроков EMBER'), 'Метки игроков EMBER');
  assert.match(global.EMB.views.settings(), /Обычный/);
});

test('launcher shell uses a top tab bar by default and keeps the sidebar as an option', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const shell = read('renderer/js/shell.js');
  const css = read('renderer/styles.css');
  assert.match(shell, /class="launcher-bar"/);
  assert.match(shell, /class="topnav"/);
  assert.match(shell, /class="statusbar"/);
  // Боковая колонка осталась как выбор пользователя: #app[data-nav="left"]
  assert.match(shell, /layout === 'left' \? `<aside class="sidebar">/);
  assert.match(css, /#app\.nav-left/);
  assert.doesNotMatch(css, /grid-template-areas: "titlebar titlebar" "sidebar main"/);
  assert.match(css, /grid-template-areas: "bar" "main" "status"/);
  // Ни одна вкладка не спрятана во вложенном меню: все пункты в одном ряду
  const model = read('renderer/js/model.js');
  const nav = model.slice(model.indexOf('EMB.NAV_ITEMS = ['), model.indexOf('EMB.LOADERS'));
  // 6 видимых вкладок: rust закомментирован и появится только при включённом флаге.
  assert.equal((nav.match(/^\s*\{ id: '/gm) || []).length, 6);
  assert.match(nav, /\/\/ \{ id: 'rust'.*feature: 'rust'/);
});
