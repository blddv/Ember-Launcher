// Какие версии Minecraft и загрузчики понимает встроенный Orange Visuals.
//
// Мод собирается отдельным jar под каждую версию игры: одна и та же логика
// (общий слой через GameDraw), разные версии Yarn/Fabric API и профиль
// совместимости для 1.20.1. Матрица читается из mods-src/orange-visuals/versions/
// targets.json — того же файла, по которому идёт сборка, поэтому лаунчер и
// сборка не расходятся.
const fs = require('fs');
const path = require('path');

const MOD_DIR = path.join(__dirname, '..', 'mods-src', 'orange-visuals');
const MATRIX = path.join(MOD_DIR, 'versions', 'targets.json');

function loadMatrix() {
  try {
    return JSON.parse(fs.readFileSync(MATRIX, 'utf8'));
  } catch (_) {
    // Нет матрицы (упакованная сборка без исходников): работаем по одной версии.
    return { targets: [{ id: '1.21.1', loader: 'fabric', minecraft: '1.21.1', supported: true }] };
  }
}

function jarName(target) {
  return `orange-visuals-${target.loader || 'fabric'}-${target.id}.jar`;
}

// «загрузчик:версия» -> файл в mods/ лаунчера. Входят только supported-цели.
function builds() {
  const out = {};
  for (const t of loadMatrix().targets || []) {
    if (t.supported === false) continue;
    out[`${t.loader || 'fabric'}:${t.id}`] = jarName(t);
  }
  return out;
}

// Все известные цели, включая подготовленные: интерфейс показывает,
// что версия поддерживается и что её jar ещё не собран.
function targets() {
  return (loadMatrix().targets || []).map(t => ({
    id: t.id,
    loader: t.loader || 'fabric',
    minecraft: t.minecraft || t.id,
    supported: t.supported !== false,
    legacy: t.legacy === true,
    note: t.note || '',
    jar: t.supported === false ? null : jarName(t),
  }));
}

function supportFor(loader, version) {
  const all = targets();
  const exact = all.find(t => t.loader === loader && t.id === version) || all.find(t => t.loader === loader && t.minecraft === version);
  if (exact) {
    return exact.supported
      ? { ok: true, build: jarName(exact) }
      : { ok: false, reason: `мод для Minecraft ${version} ещё не собран (${exact.note || 'нужен профиль сборки'})` };
  }
  const known = all.map(t => t.id).sort().join(', ');
  if (loader !== 'fabric') return { ok: false, reason: `для ${loader} мод ещё не собран` };
  return { ok: false, reason: `мод для Minecraft ${version} ещё не собран (есть: ${known})` };
}

module.exports = { builds, targets, supportFor, jarName, loadMatrix };
