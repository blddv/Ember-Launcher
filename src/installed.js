// Что уже стоит в сборке. Источник правды — файлы в папке mods.
// Запись о проекте (managed.projects) учитывается, только пока на диске есть её основной файл:
// удалил мод в менеджере или руками — он снова доступен для установки, без «уже скачано».
const fs = require('fs');
const path = require('path');
const instances = require('./instances');
const managed = require('./managed');

function modsDir(inst) {
  return path.join(instances.getGameDir(inst), 'mods');
}

const { scanJarsInDir, modIdsFromJar } = require('./jar-scan');

// Синхронный API используется менеджером модов; поиск запускает тот же разбор в worker.
function scanJars(inst) { return scanJarsInDir(modsDir(inst)); }

// Записи о проектах, у которых есть основной файл на диске. Остальные удаляются из учёта.
function validRecords(inst, jars = scanJars(inst)) {
  const present = new Set(jars.map(j => j.name));
  const all = managed.read(inst).projects;
  const keep = all.filter(p => p.files.length && present.has(p.files[0]));
  if (keep.length !== all.length) managed.setProjects(inst, keep);
  return keep;
}

// Ключи установленного (в нижнем регистре): префиксы имён файлов, modId и id проектов с файлами
function keysFor(inst) {
  const jars = scanJars(inst);
  const keys = new Set();
  for (const j of jars) {
    keys.add(j.prefix);
    for (const id of j.ids) keys.add(String(id).toLowerCase());
  }
  for (const r of validRecords(inst, jars)) keys.add(r.id.toLowerCase());
  keys.delete('');
  return [...keys];
}

// Состояние одного элемента поиска: { state: 'none' | 'current', record? }
function stateOf(inst, item, jars = scanJars(inst), recs = validRecords(inst, jars)) {
  if (!item || item.kind !== 'mod') return { state: 'none' };
  if (item.source === 'modrinth') {
    const rec = recs.find(r => r.id === item.id);
    if (rec) return { state: 'current', record: rec };
  }
  const cand = [item.id, item.slug].filter(Boolean).map(x => String(x).toLowerCase());
  const hit = jars.some(j => cand.includes(j.prefix) || j.ids.some(id => cand.includes(String(id).toLowerCase())));
  return hit ? { state: 'current' } : { state: 'none' };
}

function isInstalled(inst, item) {
  return stateOf(inst, item).state === 'current';
}

// Удаляет jar-файлы (включённые и выключенные) и их записи в учёте
function removeJars(inst, names) {
  const dir = modsDir(inst);
  for (const n of names) {
    if (!n || path.basename(n) !== n) continue;
    for (const f of [n, n + '.disabled']) {
      const p = path.join(dir, f);
      if (fs.existsSync(p)) fs.rmSync(p, { force: true });
    }
  }
  managed.removeFiles(inst, names);
}

module.exports = { keysFor, scanJars, validRecords, stateOf, isInstalled, removeJars, modIdsFromJar };
