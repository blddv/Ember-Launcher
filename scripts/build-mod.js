// Build Orange Visuals for every supported Minecraft version.
//
// Мод общий для нескольких версий игры: матрица сборок лежит в
// mods-src/orange-visuals/versions/targets.json, а версии Yarn/Fabric API —
// в versions/<id>.properties. Скрипт по очереди собирает jar для каждой цели:
//   gradle -Pminecraft_version=… -Pyarn_mappings=… -Pmod_version=… build
// и кладёт результат в mods/orange-visuals-fabric-<версия>.jar.
//
// Цель с "supported": false пропускается: профиль уже подготовлен, но jar
// в лаунчер не входит и мод в такой сборке выключается (см. src/mods.js).
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const project = path.join(root, 'mods-src', 'orange-visuals');
const versionsDir = path.join(project, 'versions');
// Версию Gradle даёт окружение: 1.20.x–1.21.5 собираются на 8.14,
// 1.21.6+ требует Gradle 9 (Loom 1.14+). CI выставляет нужную через setup-gradle.
const gradle = process.env.GRADLE_CMD || (process.platform === 'win32' ? 'gradle.bat' : 'gradle');
const shell = process.platform === 'win32';

function readProperties(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#')) out[m[1]] = m[2];
  }
  return out;
}

const base = readProperties(path.join(project, 'gradle.properties'));
const matrix = JSON.parse(fs.readFileSync(path.join(versionsDir, 'targets.json'), 'utf8'));
const version = base.mod_version;
const targets = (matrix.targets || []).filter(t => t.supported !== false);

if (!targets.length) {
  console.error('No supported mod targets in versions/targets.json');
  process.exit(1);
}

// Комбинируем параметры: gradle.properties → versions/<id>.properties.
function targetProps(t) {
  const file = path.join(versionsDir, `${t.id}.properties`);
  const props = fs.existsSync(file) ? readProperties(file) : {};
  return {
    minecraft_version: props.minecraft_version || t.minecraft || base.minecraft_version,
    yarn_mappings: props.yarn_mappings || base.yarn_mappings,
    loader_version: props.loader_version || base.loader_version,
    fabric_version: props.fabric_version || base.fabric_version,
    release: props.release || base.release || '21',
    legacy: props.legacy || 'false',
    // API текстур менялся дважды: 1.21.4 (ARGB-цвета и drawTexture со слоем)
    // и 1.21.5 (setPixel/getPixel). В коде такие места помечены //#if mc124 / mc125.
    mc124: props.mc124 || 'false',
    mc125: props.mc125 || 'false',
    mc126: props.mc126 || 'false',
    // 1.21.9+: ввод через KeyInput/Click, мир — события пакета ...rendering.v1.world,
    // у текстур нет setFilter. Такие места помечены //#if mc129.
    mc129: props.mc129 || 'false',
    loom_version: props.loom_version || '1.10.1',
  };
}

// Какие цели собирать: по умолчанию все поддерживаемые, а для CI-матрицы
// (и ручной сборки одной версии) — только перечисленные в MOD_TARGETS.
const only = (process.env.MOD_TARGETS || '').split(',').map(x => x.trim()).filter(Boolean);
const selected = only.length ? targets.filter(t => only.includes(t.id)) : targets;
if (!selected.length) {
  console.error(`No targets matched MOD_TARGETS=${only.join(',')}`);
  process.exit(1);
}

let failed = false;
for (const t of selected) {
  const p = targetProps(t);
  const args = ['--no-daemon', 'clean', 'build'];
  // gradle_version — не свойство проекта: по нему выбирается сам Gradle
  for (const [key, value] of Object.entries(p)) args.push(`-P${key}=${value}`);
  args.push(`-Pmod_version=${version}`);
  console.log(`\n=== Orange Visuals ${version} · Minecraft ${p.minecraft_version} (${t.loader}) ===`);
  const result = spawnSync(gradle, args, { cwd: project, stdio: 'inherit', shell });
  if (result.error || result.status !== 0) {
    console.error(`Build failed for Minecraft ${p.minecraft_version}.`);
    if (result.error) console.error(result.error.message);
    failed = true;
    continue;
  }
  const source = path.join(project, 'build', 'libs', `orange-visuals-${version}.jar`);
  if (!fs.existsSync(source)) {
    console.error(`Jar not found: ${source}`);
    failed = true;
    continue;
  }
  const dest = path.join(root, 'mods', `orange-visuals-${t.loader}-${t.id}.jar`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(source, dest);
  console.log('Updated bundled Orange Visuals:', dest);
}

if (failed) process.exit(1);
