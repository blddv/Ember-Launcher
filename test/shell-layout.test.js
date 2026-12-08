const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Раскладка лаунчера переключается между «вкладки сверху» и «вкладки слева».
// Тест собирает каркас в двух режимах и проверяет разметку, стили и сохранение.
const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'renderer/js/shell.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'renderer/styles.css'), 'utf8');
const store = fs.readFileSync(path.join(root, 'src/store.js'), 'utf8');
const actions = fs.readFileSync(path.join(root, 'renderer/js/actions.js'), 'utf8');

function renderLayout(layout) {
  const classes = new Set();
  const win = {
    __app: {
      dataset: {}, innerHTML: '',
      classList: { add: c => classes.add(c), remove: (...list) => list.forEach(c => classes.delete(c)), contains: c => classes.has(c) },
    },
  };
  const ctx = {
    window: win,
    document: { querySelector: sel => (sel === '#app' ? win.__app : null) },
  };
  win.EMB = win;
  vm.createContext(ctx);
  vm.runInContext(`var EMB = window.EMB;
    EMB.$ = sel => document.querySelector(sel);
    EMB.esc = s => String(s);
    EMB.t = s => String(s);
    EMB.icon = n => '<svg data-icon="' + n + '"></svg>';
    EMB.state = { view: 'home', settings: { navLayout: '${layout}' }, info: { version: '2.2.7D' } };
    EMB.NAV = [
      { group: 'Игра', items: [{ id: 'home', label: 'Главная', icon: 'home' }, { id: 'instances', label: 'Сборки', icon: 'layers' }] },
      { group: 'Прочее', items: [{ id: 'settings', label: 'Настройки', icon: 'gear' }] },
    ];
    EMB.renderSidebarFoot = () => {};`, ctx);
  vm.runInContext(shell, ctx);
  win.EMB.renderShell();
  return { EMB: win.EMB, app: win.__app, classes };
}

test('по умолчанию вкладки сверху, боковой панели нет', () => {
  const { EMB, app, classes } = renderLayout('top');
  assert.equal(EMB.navLayout(), 'top');
  // раскладка — классом: data-nav зарезервирован под вкладки
  assert.ok(classes.has('nav-top'));
  assert.equal(app.dataset.nav, undefined);
  assert.match(app.innerHTML, /<nav class="topnav"[^>]*>\s*<button class="topnav-item active" data-nav="home"/);
  assert.doesNotMatch(app.innerHTML, /class="sidebar"/);
  assert.match(app.innerHTML, /data-act="nav-layout"/);
});

test('режим «слева» рисует боковую колонку с группами и подписями', () => {
  const { EMB, app, classes } = renderLayout('left');
  assert.equal(EMB.navLayout(), 'left');
  assert.ok(classes.has('nav-left'));
  assert.ok(!classes.has('nav-top'));
  assert.match(app.innerHTML, /<aside class="sidebar">/);
  assert.match(app.innerHTML, /class="nav-label">Игра</);
  assert.match(app.innerHTML, /class="nav-item active" data-nav="home"/);
  // вкладки не дублируются в верхней панели
  assert.doesNotMatch(app.innerHTML, /class="topnav-item/);
});

test('стили знают обе раскладки', () => {
  assert.match(css, /#app\.nav-left/);
  assert.match(css, /\.sidebar \.nav-item\.active/);
});

test('выбор раскладки сохраняется в настройках и применяется сразу', () => {
  assert.match(store, /navLayout: 'top'/);
  assert.match(actions, /navLayout: EMB\.navLayout\(\)/);
  assert.match(actions, /setNavLayout/);
  assert.match(actions, /settings\.save\(\{ navLayout: next \}\)/);
});

test('переключение вкладки подсвечивает её в обеих раскладках', () => {
  // Регрессия: setView обновлял только .topnav-item, поэтому в режиме «слева»
  // выбранной выглядела лишь та вкладка, на которую кликнули (в отчёте — «Настройки»).
  for (const layout of ['left', 'top']) {
    const buttons = [];
    const win = {
      __app: {
        dataset: {}, innerHTML: '',
        classList: { add() {}, remove() {}, contains: () => false },
      },
    };
    const document = {
      querySelector: sel => (sel === '#app' ? win.__app : null),
      querySelectorAll: sel => (sel === '[data-nav]' ? buttons : []),
    };
    const ctx = { window: win, document };
    win.EMB = win;
    vm.createContext(ctx);
    vm.runInContext(`var EMB = window.EMB;
      EMB.$ = sel => document.querySelector(sel);
      EMB.esc = s => String(s);
      EMB.t = s => String(s);
      EMB.icon = n => '';
      EMB.state = { view: 'settings', settings: { navLayout: '${layout}' }, info: { version: '2.2.7D' } };
      EMB.NAV = [{ group: 'Прочее', items: [
        { id: 'home', label: 'Главная', icon: 'home' },
        { id: 'settings', label: 'Настройки', icon: 'gear' }] }];
      EMB.renderSidebarFoot = () => {};
      EMB.renderView = () => {};
      EMB.search = { canReuse: () => true, refreshStates() {}, run() {} };
      EMB.loadScreens = () => {};`, ctx);
    vm.runInContext(shell, ctx);
    // Каркас рисуется в выбранной раскладке, затем переключаемся на «Главную»
    win.EMB.renderShell();
    const made = [...win.__app.innerHTML.matchAll(/<button class="(topnav-item|nav-item)[^"]*" data-nav="(\w+)"/g)];
    assert.ok(made.length >= 2, `${layout}: ожидались две вкладки в разметке`);
    for (const m of made) {
      const cls = new Set();
      buttons.push({ dataset: { nav: m[2] }, classList: {
        add: c => cls.add(c), remove: c => cls.delete(c),
        toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)),
        contains: c => cls.has(c),
      } });
    }
    win.EMB.setView('home');
    const lit = buttons.filter(b => b.classList.contains('active')).map(b => b.dataset.nav);
    assert.deepStrictEqual(lit, ['home'], `${layout}: подсвечена должна быть только открытая вкладка`);
  }
});
