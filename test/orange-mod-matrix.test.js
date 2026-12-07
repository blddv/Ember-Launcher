const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const modBuilds = require('../src/mod-builds');

test('mod build matrix comes from versions/targets.json and matches gradle mod_version', () => {
  const matrix = JSON.parse(read('mods-src/orange-visuals/versions/targets.json'));
  const properties = read('mods-src/orange-visuals/gradle.properties');
  const version = properties.match(/^mod_version=(.+)$/m)[1].trim();
  assert.equal(matrix.mod, version);
  const ids = matrix.targets.map(t => t.id);
  assert.ok(ids.includes('1.21.1'));
  assert.ok(ids.includes('1.20.1'));
  assert.equal(new Set(ids).size, ids.length, 'targets must be unique');
});

test('every build target has its own version profile with Yarn and Fabric API', () => {
  const matrix = JSON.parse(read('mods-src/orange-visuals/versions/targets.json'));
  for (const t of matrix.targets) {
    const file = `mods-src/orange-visuals/versions/${t.id}.properties`;
    const props = read(file);
    assert.match(props, new RegExp(`minecraft_version=${t.minecraft.replace(/\./g, '\\.')}`), `${t.id}: minecraft_version`);
    assert.match(props, /yarn_mappings=\d+\.\d+(\.\d+)?\+build\.\d+/, `${t.id}: yarn_mappings`);
    assert.match(props, /fabric_version=[\d.]+/, `${t.id}: fabric_version`);
  }
});

test('launcher support follows supported targets only', () => {
  // 1.21.1 собирается всегда
  assert.deepEqual(modBuilds.supportFor('fabric', '1.21.1'), { ok: true, build: 'orange-visuals-fabric-1.21.1.jar' });
  // 1.20.1 — второй профиль сборки мода
  assert.deepEqual(modBuilds.supportFor('fabric', '1.20.1'), { ok: true, build: 'orange-visuals-fabric-1.20.1.jar' });
  // остальные загрузчики и неподдерживаемые версии объясняют причину, а не молчат
  assert.equal(modBuilds.supportFor('forge', '1.21.1').ok, false);
  const other = modBuilds.supportFor('fabric', '1.21.4');
  assert.equal(other.ok, false);
  assert.match(other.reason, /не собран/);
});

test('legacy 1.20.1 profile compiles for Java 17 and ships its own HUD source set', () => {
  const props = read('mods-src/orange-visuals/versions/1.20.1.properties');
  assert.match(props, /release=17/);
  assert.match(props, /legacy=true/);
  const build = read('mods-src/orange-visuals/build.gradle');
  assert.match(build, /src\/legacy\/java/);
  assert.match(build, /src\/legacy\/resources/);
  // Общий слой не должен напрямую зависеть от DrawContext: только через GameDraw
  const shared = ['HudOverlay', 'Minimap', 'FullMapScreen', 'OrangeScreen', 'MapSettingsScreen', 'TerrainMap'];
  for (const name of shared) {
    const src = read(`mods-src/orange-visuals/src/main/java/com/ember/visuals/${name}.java`);
    assert.doesNotMatch(src, /ctx\.drawTextWithShadow|ctx\.fill\(|ctx\.fillGradient|ctx\.drawCenteredTextWithShadow/,
      `${name} must draw through GameDraw`);
  }
});
