const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Карта настроек лаунчера должна покрывать все поля Config.java: пользователь
// просил включать и выключать каждую функцию мода. Тест читает обе стороны —
// и Java-конфиг, и карту интерфейса — и не даёт им разойтись.
const root = path.join(__dirname, '..');
const configJava = fs.readFileSync(path.join(root, 'mods-src/orange-visuals/src/main/java/com/ember/visuals/Config.java'), 'utf8');

function loadMap() {
  const win = {};
  const ctx = { window: win, document: { getElementById: () => null, querySelector: () => null } };
  win.EMB = win;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'renderer/js/orange-settings.js'), 'utf8'), ctx);
  return win.EMB.orange;
}

const map = loadMap();

// Поля, которые настраиваются не переключателем в карточке мода: служебная
// отметка схемы, пути, адрес сервиса и цвета, которые задаются темой.
const SERVICE = new Set(['schema', 'musicFolder', 'presenceUrl', 'hudColor', 'panelOrder']);
// panelOrder настраивается отдельным списком панелей, а не переключателем.

const configFields = [...configJava.matchAll(/public\s+(?:boolean|int|double|String)\s+(\w+)\s*=/g)].map(m => m[1]);

test('каждое поле Config.java есть в карте настроек лаунчера', () => {
  const keys = new Set(map.SETTINGS.map(s => s.key));
  const missing = configFields.filter(f => !SERVICE.has(f) && !keys.has(f) && !map.KEYS.some(k => k[0] === f));
  assert.deepEqual(missing, [], 'без переключателя в лаунчере остались: ' + missing.join(', '));
});

test('карта не придумывает полей, которых нет в моде', () => {
  // enabled — включатель всего мода в лаунчере, в конфиг игры он не пишется
  const launcherOnly = new Set(['enabled', 'panelOrder']);
  for (const s of map.SETTINGS) {
    if (launcherOnly.has(s.key)) continue;
    assert.ok(configFields.includes(s.key), `лишнее поле в карте: ${s.key}`);
  }
  for (const [k] of map.KEYS) assert.ok(configFields.includes(k), `лишняя клавиша в карте: ${k}`);
});

test('у каждой настройки есть подпись, группа и значение по умолчанию', () => {
  const groups = new Set(map.GROUPS.map(g => g[0]));
  for (const s of map.SETTINGS) {
    assert.ok(s.label && typeof s.label === 'string', `${s.key}: нет подписи`);
    assert.ok(groups.has(s.group), `${s.key}: неизвестная группа ${s.group}`);
    assert.ok(s.def !== undefined, `${s.key}: нет значения по умолчанию`);
    assert.ok(['bool', 'number', 'enum'].includes(s.type), `${s.key}: неизвестный тип`);
    if (s.rel) assert.ok(map.byKey(s.rel), `${s.key}: зависимость от неизвестного поля ${s.rel}`);
  }
});

test('значения по умолчанию совпадают с Config.java', () => {
  const defaults = map.defaults();
  for (const s of map.SETTINGS) {
    if (s.type === 'enum' && typeof s.def === 'string') continue;
    if (!configFields.includes(s.key)) continue;
    const m = configJava.match(new RegExp(`public\\s+(?:boolean|int|double)\\s+${s.key}\\s*=\\s*([^;]+);`));
    if (!m) continue;
    const raw = m[1].trim();
    if (/^(true|false)$/.test(raw)) assert.equal(defaults[s.key], raw === 'true', `${s.key}: ${defaults[s.key]} != ${raw}`);
    else if (/^-?\d+(\.\d+)?$/.test(raw)) assert.equal(Number(defaults[s.key]), Number(raw), `${s.key}: ${defaults[s.key]} != ${raw}`);
  }
});

test('карта отдаёт полный список для сохранения и умеет сравнивать версии', () => {
  assert.equal(typeof map.readValues, 'function');
  const values = map.readValues({});
  assert.equal(values.slice, undefined);
  assert.equal(map.SETTINGS.find(s => s.key === 'targetHud').def, false);
  assert.equal(map.SETTINGS.find(s => s.key === 'theme').def, 'ember');
  assert.equal(map.cmpVersion('1.10.0', '1.9.0'), 1);
  assert.equal(map.cmpVersion('1.9.0', '1.10.0'), -1);
  assert.equal(map.cmpVersion('1.10.0', '1.10'), 0);
});

test('сборка мода и экран настроек знают один и тот же порядок панелей', () => {
  // Массив приходит из другого контекста vm — сравниваем по содержимому
  assert.equal(JSON.stringify(map.DEFAULT_PANEL_ORDER), JSON.stringify(['info', 'target', 'combo', 'keys', 'armor', 'totems', 'break', 'nowplaying', 'potions']));
  const combatJava = fs.readFileSync(path.join(root, 'mods-src/orange-visuals/src/main/java/com/ember/visuals/CombatHud.java'), 'utf8');
  for (const name of ['keys', 'armor', 'totems']) assert.ok(combatJava.includes(`"${name}"`), `панель ${name} не рисуется модом`);
});
