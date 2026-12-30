const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Экран настроек на Linux показывает выбор оконного бэкенда (Wayland / X11).
// Тест поднимает весь интерфейс в песочнице и проверяет разметку карточки.
const root = path.join(__dirname, '../renderer');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(x => x[1]);

async function bootRenderer(info, settings) {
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
    info: async () => info,
    settings: { get: async () => settings, save: async p => ({ ...settings, ...p }) },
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
  return global.EMB;
}

const LINUX_INFO = {
  language: 'ru', version: 'test', platform: 'linux',
  windowDrag: 'native', ozone: 'wayland', ozoneSession: 'wayland',
  ozoneAvailable: { wayland: true, x11: true },
};

test('Linux: карточка «Окно на Linux» с выбором бэкенда', async () => {
  const EMB = await bootRenderer(LINUX_INFO, { ram: 4096, perf: { preset: 'standard' }, orangeVisuals: {}, linuxBackend: 'x11' });
  const htmlView = EMB.views.settings();
  assert.match(htmlView, /id="linux-backend"/);
  assert.match(htmlView, /<option value="auto"/);
  assert.match(htmlView, /<option value="wayland"/);
  assert.match(htmlView, /<option value="x11" selected/);
  // Фактический бэкенд виден пользователю
  assert.match(htmlView, /Сейчас: Wayland/);
});

test('Linux: недоступный в сессии бэкенд выключен в списке', async () => {
  const EMB = await bootRenderer(
    { ...LINUX_INFO, ozone: 'x11', ozoneSession: 'x11', ozoneAvailable: { wayland: false, x11: true } },
    { ram: 4096, perf: { preset: 'standard' }, orangeVisuals: {}, linuxBackend: 'auto' },
  );
  const htmlView = EMB.views.settings();
  assert.match(htmlView, /<option value="wayland"[^>]*disabled/);
  assert.doesNotMatch(htmlView, /<option value="x11"[^>]*disabled/);
});

test('Windows/macOS: карточки Wayland нет', async () => {
  const EMB = await bootRenderer(
    { language: 'ru', version: 'test', platform: 'win32', windowDrag: 'native', ozone: 'native' },
    { ram: 4096, perf: { preset: 'standard' }, orangeVisuals: {}, linuxBackend: 'auto' },
  );
  assert.doesNotMatch(EMB.views.settings(), /id="linux-backend"/);
});

test('смена бэкенда уходит в main-процесс, а не в обычное сохранение настроек', () => {
  const preload = fs.readFileSync(path.join(__dirname, '../preload.js'), 'utf8');
  const ipcApp = fs.readFileSync(path.join(__dirname, '../src/ipc-app.js'), 'utf8');
  const events = fs.readFileSync(path.join(__dirname, '../renderer/js/events.js'), 'utf8');
  assert.match(preload, /linux:\s*\{[^}]*setBackend[^}]*linux:setBackend/s);
  assert.match(ipcApp, /ipcMain\.handle\('linux:setBackend'/);
  assert.match(ipcApp, /app\.relaunch/);
  assert.match(events, /el\.id === 'linux-backend'/);
});
