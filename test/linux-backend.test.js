const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveBackend, sessionBackend, readOzoneArgs, normalizeBackend, relaunchArgs,
} = require('../src/linux-backend');

// Окружение сессий: KDE Wayland (есть WAYLAND_DISPLAY и XWayland-DISPLAY)
const WAYLAND_ENV = { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0' };
const X11_ENV = { XDG_SESSION_TYPE: 'x11', DISPLAY: ':0' };

const resolve = (over = {}) => resolveBackend({
  platform: 'linux', argv: ['ember'], env: WAYLAND_ENV, preference: 'auto',
  electronMajor: 45, restarted: false, ...over,
});

test('не Linux — нативное окно без Ozone-флагов', () => {
  const r = resolve({ platform: 'win32', env: {} });
  assert.equal(r.mode, 'native');
  assert.equal(r.ozone, 'native');
  assert.equal(r.relaunch, null);
  assert.equal(r.source, 'not-linux');
});

test('Wayland-сессия на свежем Electron: нативный Wayland, без перезапуска', () => {
  const r = resolve();
  assert.equal(r.actual, 'wayland');
  assert.equal(r.desired, 'wayland');
  assert.equal(r.ozone, 'wayland');
  // Под Wayland окно двигает композитор через CSS drag-регион
  assert.equal(r.mode, 'native');
  assert.equal(r.relaunch, null);
});

test('X11-сессия: X11 и ручное перетаскивание окна из main', () => {
  const r = resolve({ env: X11_ENV });
  assert.equal(r.actual, 'x11');
  assert.equal(r.ozone, 'x11');
  assert.equal(r.mode, 'js');
  assert.equal(r.relaunch, null);
});

test('Electron < 38 под Wayland остаётся на X11 (авто = как выбрал Electron)', () => {
  const r = resolve({ electronMajor: 31 });
  assert.equal(r.actual, 'x11');
  assert.equal(r.desired, 'x11');
  assert.equal(r.mode, 'js');
  assert.equal(r.relaunch, null);
});

test('настройка «X11» в Wayland-сессии: перезапуск с флагом', () => {
  const r = resolve({ preference: 'x11' });
  assert.equal(r.actual, 'wayland');
  assert.deepEqual(r.relaunch, ['--ozone-platform=x11']);
  assert.equal(r.ozone, 'x11');
  assert.equal(r.mode, 'js');
  assert.equal(r.source, 'relaunch');
});

test('настройка «Wayland» в X11-сессии без WAYLAND_DISPLAY не ломает окно', () => {
  const r = resolve({ env: X11_ENV, preference: 'wayland' });
  assert.equal(r.relaunch, null);
  assert.equal(r.ozone, 'x11');
  assert.equal(r.mode, 'js');
  assert.equal(r.source, 'unavailable');
});

test('переменная окружения важнее настройки, флаг командной строки — важнее всего', () => {
  const envWin = resolve({ preference: 'wayland', env: { ...X11_ENV, EMBER_OZONE_PLATFORM: 'x11' } });
  assert.equal(envWin.desired, 'x11');
  assert.equal(envWin.source, 'env');

  const cli = resolve({ preference: 'wayland', argv: ['ember', '--ozone-platform=x11'] });
  assert.equal(cli.actual, 'x11');
  assert.equal(cli.desired, 'x11');
  assert.equal(cli.relaunch, null);
  assert.equal(cli.mode, 'js');
  assert.equal(cli.source, 'cli');
});

test('глобальный ELECTRON_OZONE_PLATFORM_HINT уважается, если выбора нет', () => {
  const r = resolve({ env: { ...WAYLAND_ENV, ELECTRON_OZONE_PLATFORM_HINT: 'x11' } });
  assert.equal(r.actual, 'x11');
  assert.equal(r.desired, 'x11');
  assert.equal(r.relaunch, null);
  assert.equal(r.mode, 'js');
});

test('после неудачного перезапуска второй раз не перезапускаемся', () => {
  const r = resolve({ preference: 'x11', restarted: true });
  assert.equal(r.relaunch, null);
  assert.equal(r.source, 'relaunch-failed');
  // Режим соответствует тому, что реально запущено
  assert.equal(r.ozone, 'wayland');
  assert.equal(r.mode, 'native');
});

test('EMBER_OZONE_PLATFORM=wayland в Wayland-сессии ничего не меняет', () => {
  const r = resolve({ env: { ...WAYLAND_ENV, EMBER_OZONE_PLATFORM: 'wayland' } });
  assert.equal(r.relaunch, null);
  assert.equal(r.mode, 'native');
});

test('availability показывает, какие бэкенды доступны в сессии', () => {
  assert.deepEqual(resolve().availability, { wayland: true, x11: true });
  assert.deepEqual(resolve({ env: { WAYLAND_DISPLAY: 'wayland-0' } }).availability, { wayland: true, x11: false });
  assert.deepEqual(resolve({ env: X11_ENV }).availability, { wayland: false, x11: true });
});

test('sessionBackend определяет сессию по WAYLAND_DISPLAY и XDG_SESSION_TYPE', () => {
  assert.equal(sessionBackend({ XDG_SESSION_TYPE: 'wayland' }), 'wayland');
  assert.equal(sessionBackend({ WAYLAND_DISPLAY: 'wayland-1' }), 'wayland');
  assert.equal(sessionBackend({ DISPLAY: ':0' }), 'x11');
  assert.equal(sessionBackend({}), 'x11');
});

test('readOzoneArgs понимает --ozone-platform и --ozone-platform-hint', () => {
  assert.deepEqual(readOzoneArgs(['x', '--ozone-platform=wayland']), { ozone: 'wayland', hint: '' });
  assert.deepEqual(readOzoneArgs(['x', '--ozone-platform-hint=auto']), { ozone: '', hint: 'auto' });
  assert.deepEqual(readOzoneArgs(['x']), { ozone: '', hint: '' });
});

test('normalizeBackend: синонимы и мусор', () => {
  assert.equal(normalizeBackend('XWayland'), 'x11');
  assert.equal(normalizeBackend(' wayland '), 'wayland');
  assert.equal(normalizeBackend('AUTO'), 'auto');
  assert.equal(normalizeBackend('whatever'), '');
  assert.equal(normalizeBackend(null), '');
});

test('relaunchArgs убирает прежние Ozone-флаги и ставит новый', () => {
  const argv = ['/app/ember', '--ozone-platform=x11', '--enable-logging', '--ozone-platform-hint=auto'];
  // app.relaunch принимает аргументы без пути к приложению (process.argv.slice(1))
  assert.deepEqual(relaunchArgs('wayland', argv), ['--enable-logging', '--ozone-platform=wayland']);
  assert.deepEqual(relaunchArgs('auto', argv), ['--enable-logging']);
  assert.deepEqual(relaunchArgs('x11', ['/app/ember']), ['--ozone-platform=x11']);
});

test('--ozone-platform-hint в командной строке уважается', () => {
  const auto = resolve({ argv: ['ember', '--ozone-platform-hint=auto'] });
  assert.equal(auto.actual, 'wayland');
  assert.equal(auto.relaunch, null);
  assert.equal(auto.mode, 'native');

  const forced = resolve({ env: WAYLAND_ENV, argv: ['ember', '--ozone-platform-hint=x11'] });
  assert.equal(forced.actual, 'x11');
  assert.equal(forced.mode, 'js');
  assert.equal(forced.relaunch, null);
});
