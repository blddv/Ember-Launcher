// ===== Linux: оконный бэкенд — нативный Wayland или X11/XWayland =====
// Ozone-платформу Electron выбирает до старта JS: по сессии (с Electron 38
// нативный Wayland — умолчание при наличии WAYLAND_DISPLAY), по
// `--ozone-platform`, `--ozone-platform-hint` или ELECTRON_OZONE_PLATFORM_HINT.
// Из JS это уже не переопределить, поэтому смена бэкенда — это перезапуск
// лаунчера с нужным флагом (единожды, флаг-страховка EMBER_BACKEND_RELAUNCH).
//
// Два способа таскать frameless-окно:
//   mode 'native' (Wayland) — оставляем CSS -webkit-app-region: drag: под
//     Wayland перетаскиванием окна управляет композитор через xdg_toplevel.move,
//     а win.setPosition()/screen.getCursorScreenPoint() там не работают.
//   mode 'js' (X11/XWayland) — drag-регион отключён: Electron отдаёт такой
//     прямоугольник оконному менеджеру, KWin забирает mouse-события себе
//     (electron/electron#1354, bugs.kde.org/483494). Окно двигаем из main
//     по screen.getCursorScreenPoint() + win.setPosition().
const fs = require('fs');
const path = require('path');

// Пользовательский выбор бэкенда: 'auto' — по текущей сессии.
const BACKENDS = ['auto', 'wayland', 'x11'];

function normalizeBackend(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  if (v === 'auto' || v === 'wayland' || v === 'x11') return v;
  // Синонимы, которые встречаются в переменных окружения и ярлыках
  if (v === 'xwayland' || v === 'xorg' || v === 'x') return 'x11';
  if (v === 'wl' || v === 'wlroots') return 'wayland';
  return '';
}

function normalizePreference(value) {
  return normalizeBackend(value) || 'auto';
}

// Разбираем флаги Ozone в командной строке (их же видит Electron до JS).
function readOzoneArgs(argv) {
  let ozone = '';
  let hint = '';
  for (const raw of argv || []) {
    const arg = String(raw);
    if (arg.startsWith('--ozone-platform=')) ozone = normalizeBackend(arg.slice('--ozone-platform='.length));
    else if (arg.startsWith('--ozone-platform-hint=')) hint = normalizeBackend(arg.slice('--ozone-platform-hint='.length));
  }
  return { ozone, hint };
}

function hasWaylandDisplay(env) {
  return !!(env && env.WAYLAND_DISPLAY);
}

function hasX11Display(env) {
  return !!(env && env.DISPLAY);
}

// Сессия пользователя: Wayland, если есть WAYLAND_DISPLAY или XDG_SESSION_TYPE=wayland.
function sessionBackend(env) {
  const e = env || {};
  if (e.XDG_SESSION_TYPE === 'wayland' || hasWaylandDisplay(e)) return 'wayland';
  return 'x11';
}

function modeFor(backend) {
  return backend === 'wayland' ? 'native' : 'js';
}

// Чистая функция решения — её же проверяют тесты.
// preference: 'auto' | 'wayland' | 'x11' (настройка лаунчера)
// Возвращает: как Electron стартовал (actual), какой бэкенд нужен (desired),
// нужен ли перезапуск (relaunch) и как двигать окно (mode).
function resolveBackend(input = {}) {
  const platform = input.platform || 'linux';
  const argv = input.argv || [];
  const env = input.env || {};
  const preference = normalizePreference(input.preference);
  const restarted = !!input.restarted;
  const major = Number(input.electronMajor) > 0 ? Number(input.electronMajor) : 38;

  const availability = { wayland: hasWaylandDisplay(env), x11: hasX11Display(env) };

  if (platform !== 'linux') {
    return {
      platform, mode: 'native', ozone: 'native', actual: 'native', desired: 'native',
      session: '', preference, availability, relaunch: null, source: 'not-linux',
    };
  }

  const session = sessionBackend(env);
  const cli = readOzoneArgs(argv);
  const envChoice = normalizeBackend(env.EMBER_OZONE_PLATFORM);
  // Подсказка Ozone: флаг важнее глобальной переменной, но оба означают «по сессии» при auto.
  const hint = cli.hint || normalizeBackend(env.ELECTRON_OZONE_PLATFORM_HINT);

  // 1. Что Electron выбрал сам до запуска нашего JS.
  let actual;
  if (cli.ozone) actual = cli.ozone;                           // явный флаг платформы
  else if (hint && hint !== 'auto') actual = hint;             // подсказка платформы
  else if (hint === 'auto' || major >= 38) actual = session;   // авто-выбор по сессии
  else actual = 'x11';                                         // Electron < 38 по умолчанию X11

  // 2. Что хочет пользователь. Приоритет: флаг → переменная → настройка → подсказка → авто.
  let desired;
  let source;
  if (cli.ozone) { desired = cli.ozone; source = 'cli'; }
  else if (envChoice) { desired = envChoice === 'auto' ? session : envChoice; source = 'env'; }
  else if (preference !== 'auto') { desired = preference; source = 'setting'; }
  else if (hint) { desired = hint === 'auto' ? session : hint; source = 'hint'; }
  // Выбора нет — «авто»: доверяем тому, что выбрал сам Electron (по сессии),
  // и никогда не перезапускаемся ради этого.
  else { desired = actual; source = 'session'; }

  let relaunch = null;
  let mode = modeFor(actual);
  let ozone = actual;

  if (desired !== actual) {
    const available = desired === 'wayland' ? availability.wayland : availability.x11;
    if (!available) {
      // Просили бэкенд, которого нет в этой сессии (например, Wayland без
      // WAYLAND_DISPLAY): остаёмся на рабочем, иначе окно просто не откроется.
      source = 'unavailable';
    } else if (restarted) {
      // Перезапуск уже был и не помог — второй раз не рискуем.
      source = 'relaunch-failed';
    } else {
      relaunch = ['--ozone-platform=' + desired];
      ozone = desired;
      mode = modeFor(desired);
      source = 'relaunch';
    }
  }

  return { platform, mode, ozone, actual, desired, session, preference, availability, relaunch, source };
}

function parseElectronMajor(version) {
  const major = parseInt(String(version || '').split('.')[0], 10);
  return Number.isFinite(major) ? major : 0;
}

function electronModule() {
  try { return require('electron'); } catch (_) { return null; } // в тестах Electron нет
}

// Настройка хранится в launcher.json рядом с остальными. Читаем файл напрямую:
// выбор нужен до app.whenReady(), а store.load() поднимает safeStorage.
function settingsFile() {
  try {
    const { dirs } = require('./paths');
    return path.join(dirs.base, 'launcher.json');
  } catch (_) {
    return '';
  }
}

function readStoredPreference(file) {
  const target = file || settingsFile();
  if (!target) return 'auto';
  try {
    const raw = JSON.parse(fs.readFileSync(target, 'utf8'));
    return normalizePreference(raw && raw.linuxBackend);
  } catch (_) {
    return 'auto'; // первый запуск или файл ещё не создан
  }
}

// Тонкая обёртка над resolveBackend: берёт реальные окружение/аргументы.
// overrides нужны тестам и повторному расчёту.
function detectLinuxWindowBackend(overrides = {}) {
  const electron = overrides.electron !== undefined ? overrides.electron : electronModule();
  const env = overrides.env || process.env;
  const app = electron && electron.app;
  let argv = overrides.argv;
  if (!argv) {
    argv = process.argv.slice();
    // Флаги, добавленные при старте самим Electron (executableArgs), лежат
    // в командной строке процесса — их достаточно.
    try {
      if (app && app.commandLine) {
        const ozone = app.commandLine.getSwitchValue('ozone-platform');
        if (ozone && !argv.some(a => String(a).startsWith('--ozone-platform='))) argv.push('--ozone-platform=' + ozone);
      }
    } catch (_) { /* командная строка недоступна */ }
  }
  return resolveBackend({
    platform: overrides.platform || process.platform,
    argv,
    env,
    preference: overrides.preference !== undefined ? overrides.preference : readStoredPreference(overrides.settingsFile),
    electronMajor: overrides.electronMajor !== undefined
      ? overrides.electronMajor
      : parseElectronMajor(process.versions.electron),
    restarted: overrides.restarted !== undefined ? overrides.restarted : env.EMBER_BACKEND_RELAUNCH === '1',
  });
}

// Кэш: бэкенд не меняется в течение жизни процесса.
let current = null;
function getLinuxBackend() {
  if (!current) current = detectLinuxWindowBackend();
  return current;
}

function windowDragMode() {
  return getLinuxBackend().mode;
}

// Перезапуск в нужный бэкенд не удался (AppImage, права и т.п.): работаем тем,
// что реально запущено, — иначе перетаскивание будет заведомо нерабочим.
function markRelaunchFailed() {
  const backend = getLinuxBackend();
  backend.mode = modeFor(backend.actual);
  backend.ozone = backend.actual;
  backend.relaunch = null;
  backend.source = 'relaunch-failed';
  return backend;
}

// Аргументы для app.relaunch: убираем прежние Ozone-флаги и ставим новый.
// 'auto' — вообще без флага, Electron выберет по сессии.
function relaunchArgs(backend, argv = process.argv) {
  const target = normalizeBackend(backend);
  const args = argv.slice(1).filter(arg => {
    const a = String(arg);
    return !a.startsWith('--ozone-platform=') && !a.startsWith('--ozone-platform-hint=');
  });
  if (!target || target === 'auto') return args;
  return args.concat('--ozone-platform=' + target);
}

module.exports = {
  BACKENDS,
  normalizeBackend,
  normalizePreference,
  readOzoneArgs,
  sessionBackend,
  resolveBackend,
  detectLinuxWindowBackend,
  readStoredPreference,
  getLinuxBackend,
  windowDragMode,
  markRelaunchFailed,
  relaunchArgs,
};
