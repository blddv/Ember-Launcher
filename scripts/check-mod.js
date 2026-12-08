// Не выпускаем лаунчер с JAR, версия которого не совпадает с версией исходников
// (и со списком целей сборки: каждая поддерживаемая версия Minecraft должна
// иметь свой jar в mods/).
const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');

const root = path.join(__dirname, '..');
const matrixPath = path.join(root, 'mods-src/orange-visuals/versions/targets.json');

function readModVersion(properties) {
  const match = properties.match(/^mod_version=(.+)$/m);
  return match ? match[1].trim() : null;
}

function readModJar(file) {
  const metadata = JSON.parse(new AdmZip(file).readAsText('fabric.mod.json'));
  return { id: metadata.id, version: metadata.version, minecraft: metadata.depends && metadata.depends.minecraft };
}

function versionsMatch(properties, jar) {
  const version = readModVersion(properties);
  if (!version) return false;
  try {
    const metadata = readModJar(jar);
    return metadata.id === 'orangevisuals' && metadata.version === version;
  } catch (_) { return false; }
}

function jarName(target) {
  return `orange-visuals-${target.loader || 'fabric'}-${target.id}.jar`;
}

/** Проверяет все поддерживаемые цели сборки. Возвращает список проблем. */
function checkArtifacts(dir = root) {
  const problems = [];
  const properties = fs.readFileSync(path.join(root, 'mods-src/orange-visuals/gradle.properties'), 'utf8');
  const version = readModVersion(properties);
  let matrix = { targets: [] };
  try { matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf8')); } catch (_) { /* ниже попадёт в ошибки */ }
  // В CI каждый job собирает одну версию: MOD_TARGETS ограничивает проверку ею.
  const only = (process.env.MOD_TARGETS || '').split(',').map(x => x.trim()).filter(Boolean);
  const targets = (matrix.targets || [])
    .filter(t => t.supported !== false)
    .filter(t => !only.length || only.includes(t.id));
  if (!targets.length) problems.push('в versions/targets.json нет ни одной поддерживаемой цели');
  if (matrix.mod && version && matrix.mod !== version) {
    problems.push(`versions/targets.json: mod ${matrix.mod} не совпадает с gradle.properties (${version})`);
  }
  for (const target of targets) {
    const file = path.join(dir, 'mods', jarName(target));
    if (!versionsMatch(properties, file)) {
      problems.push(`${jarName(target)} отсутствует или собран из другой версии исходников`);
    }
  }
  return problems;
}

if (require.main === module) {
  const problems = checkArtifacts();
  if (problems.length) {
    for (const p of problems) console.error(`Orange Visuals: ${p}`);
    console.error('Run npm run build:mod with JDK 21 and Gradle 8.14 before packaging.');
    process.exitCode = 1;
  }
}
module.exports = { versionsMatch, checkArtifacts, readModJar, jarName, readModVersion };
