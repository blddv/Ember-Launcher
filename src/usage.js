// Отправка сигналов на мини-сайт EMBER (Vercel): «лаунчер работает» раз в две
// минуты, чтобы на сайте были живые счётчики.
//
// Что уходит: случайный идентификатор установки (генерируется здесь), флаг
// «играю» и флаг «Orange Visuals включён». Ничего больше — ни аккаунта, ни UUID
// игрока, ни серверов, ни IP в явном виде. Отправка добровольная: включается
// тумблером в настройках, по умолчанию выключена.
//
// Модем подключается к /api/heartbeat; адрес сайта один для всех сборок.
const crypto = require('crypto');
const store = require('./store');
const http = require('./http');
const { ctx } = require('./app-context');

const SITE = 'https://ember-launcher-site.vercel.app';
const HEARTBEAT_MS = 120 * 1000;

let timer = null;
let inFlight = false;
let lastMod = false;

function settings() {
  const s = store.get();
  const usage = s && s.usage && typeof s.usage === 'object' ? s.usage : {};
  return { enabled: usage.telemetry === true, id: ensureId() };
}

// Идентификатор установки создаётся один раз и живёт в launcher.json.
function ensureId() {
  const current = store.get('usageId');
  if (typeof current === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(current)) return current;
  const id = crypto.randomUUID();
  store.set('usageId', id);
  return id;
}

function snapshot() {
  const running = ctx.running && ctx.running.instanceId;
  let platform = 'java';
  let playing = false;
  let mod = false;
  if (running) {
    playing = true;
    try {
      const instances = require('./instances');
      const inst = instances.find(running);
      if (inst) platform = instances.platformOf(inst) === 'java' ? 'java' : (inst.loader === 'horizon' ? 'horizon' : 'rustcraft');
    } catch (_) { /* сборки нет — считаем обычной Java */ }
    mod = !!lastMod;
  }
  return { instance: ensureId(), playing, mod, platform };
}

// Состояние мода сообщает цикл запуска (src/launch.js) через mod:status.
function noteModState(active) {
  lastMod = !!active;
}

async function beat(force = false) {
  const cfg = settings();
  if (!cfg.enabled && !force) return { skipped: true };
  if (inFlight) return { skipped: true };
  inFlight = true;
  try {
    const body = snapshot();
    await http.fetchBuffer(`${SITE}/api/heartbeat`, {
      method: 'POST',
      json: body,
      attempts: 2,
      connectMs: 10000,
      idleMs: 10000,
      overallMs: 20000,
    });
    return { ok: true };
  } catch (_) {
    // Сайт недоступен — это не ошибка лаунчера, просто пропускаем такт.
    return { ok: false };
  } finally {
    inFlight = false;
  }
}

// Запуск фонового цикла. Вызывается из main после старта приложения.
function start() {
  stop();
  if (!settings().enabled) return;
  setTimeout(() => { beat(); }, 3000).unref?.();
  timer = setInterval(() => { beat(); }, HEARTBEAT_MS);
  if (timer.unref) timer.unref();
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

// Настройки поменяли — пересобираем цикл и сразу подаём голос.
function refresh() {
  stop();
  if (settings().enabled) {
    start();
    beat();
  }
}

function siteUrl() {
  let os = process.platform;
  try { os = require('os').type() || os; } catch (_) { /* без ОС тоже откроется */ }
  const version = require('../package.json').version;
  const query = new URLSearchParams({ from: 'launcher', v: version, os: String(os).slice(0, 60) });
  return `${SITE}/?${query.toString()}`;
}

function registerUsageIpc() {
  // Electron подтягиваем только здесь: модуль импортируется и в тестах Node.
  const { ipcMain, shell } = require('electron');
  ipcMain.handle('usage:open-site', () => shell.openExternal(siteUrl()));
  ipcMain.handle('usage:heartbeat', () => beat(true));
}

module.exports = { start, stop, refresh, beat, noteModState, settings, siteUrl, registerUsageIpc, SITE };
