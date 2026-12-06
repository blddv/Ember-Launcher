// Не выпускаем лаунчер с JAR, версия которого не совпадает с версией исходников.
const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');
const root = path.join(__dirname, '..');

function versionsMatch(properties, jar) {
  const match = properties.match(/^mod_version=(.+)$/m);
  if (!match) return false;
  try {
    const metadata = JSON.parse(new AdmZip(jar).readAsText('fabric.mod.json'));
    return metadata.id === 'orangevisuals' && metadata.version === match[1].trim();
  } catch (_) { return false; }
}
if (require.main === module) {
  const properties = fs.readFileSync(path.join(root, 'mods-src/orange-visuals/gradle.properties'), 'utf8');
  if (!versionsMatch(properties, path.join(root, 'mods/orange-visuals-fabric-1.21.1.jar'))) {
    console.error('Bundled Orange Visuals is missing or out of date. Run npm run build:mod with JDK 21 and Gradle 8.8 before packaging.');
    process.exitCode = 1;
  }
}
module.exports = { versionsMatch };
