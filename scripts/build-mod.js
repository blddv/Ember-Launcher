// Build the Fabric mod before creating launcher distributions.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const project = path.join(root, 'mods-src', 'orange-visuals');
const command = process.platform === 'win32' ? 'gradle.bat' : 'gradle';
const result = spawnSync(command, ['--no-daemon', 'clean', 'build'], { cwd: project, stdio: 'inherit', shell: process.platform === 'win32' });
if (result.error || result.status !== 0) {
  console.error('Orange Visuals build failed. Install JDK 21 and Gradle 8.8.');
  if (result.error) console.error(result.error.message);
  process.exit(result.status || 1);
}
const properties = fs.readFileSync(path.join(project, 'gradle.properties'), 'utf8');
const match = properties.match(/^mod_version=(.+)$/m);
if (!match) throw new Error('mod_version missing');
const source = path.join(project, 'build', 'libs', `orange-visuals-${match[1].trim()}.jar`);
const dest = path.join(root, 'mods', 'orange-visuals-fabric-1.21.1.jar');
fs.copyFileSync(source, dest);
console.log('Updated bundled Orange Visuals:', dest);
