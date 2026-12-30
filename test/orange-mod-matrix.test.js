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

test('mod covers every 1.21.x version that still uses the DrawContext stack', () => {
  // 1.21.1–1.21.5 рисуют HUD через DrawContext, поэтому один и тот же слой
  // собирается под каждую из них — это и есть «мод для больших версий».
  for (const id of ['1.21.4', '1.21.1', '1.21.5']) {
    assert.deepEqual(modBuilds.supportFor('fabric', id), { ok: true, build: `orange-visuals-fabric-${id}.jar` }, id);
  }
  // 1.21.6–1.21.8 (GuiRenderState) собираются своим Loom 1.14 — версия в матрице.
  assert.equal(modBuilds.supportFor('fabric', '1.21.8').ok, true);
  // 1.21.9+ сменил события ввода и setFilter у текстур — для 1.21.11 есть сборка
  const newest = modBuilds.supportFor('fabric', '1.21.11');
  assert.equal(newest.ok, true);
  // 1.20.x ждут отдельного legacy-слоя
  assert.equal(modBuilds.supportFor('fabric', '1.20.1').ok, false);
  // Остальные загрузчики объясняют причину
  assert.equal(modBuilds.supportFor('forge', '1.21.1').ok, false);
  // Версии вне матрицы перечисляют, для чего мод собран
  const other = modBuilds.supportFor('fabric', '1.19.4');
  assert.equal(other.ok, false);
  assert.match(other.reason, /не собран/);
  assert.match(other.reason, /1\.21\.4/);
});

test('every supported target keeps the mod dependency range of its own version line', () => {
  // fabric.mod.json основного слоя должен пускать 1.21.x целиком: иначе jar
  // соберётся под 1.21.5, но Fabric откажется его грузить.
  const meta = JSON.parse(read('mods-src/orange-visuals/src/main/resources/fabric.mod.json'));
  // Мод собран и для 1.21.11 (последняя обфусцированная версия).
  assert.match(meta.depends.minecraft, />=1\.21\.1 <1\.22/);
  for (const id of ['1.21.4', '1.21.1']) {
    assert.ok(modBuilds.builds()['fabric:' + id], `${id} must be in the launcher build map`);
  }
});

test('legacy 1.20.1 profile compiles for Java 17 and ships its own HUD source set', () => {
  const props = read('mods-src/orange-visuals/versions/1.20.1.properties');
  assert.match(props, /release=17/);
  assert.match(props, /legacy=true/);
  const build = read('mods-src/orange-visuals/build.gradle');
  assert.match(build, /src\/legacy\/java/);
  assert.match(build, /src\/legacy\/resources/);
  // Общий слой не должен напрямую зависеть от DrawContext: только через GameDraw
  const shared = ['HudOverlay', 'Minimap', 'FullMapScreen', 'OrangeScreen', 'MapSettingsScreen', 'TerrainMap',
    'CombatHud', 'Combat', 'DamageNumbers', 'Crosshair', 'Panels'];
  for (const name of shared) {
    const src = read(`mods-src/orange-visuals/src/main/java/com/ember/visuals/${name}.java`);
    assert.doesNotMatch(src, /ctx\.drawTextWithShadow|ctx\.fill\(|ctx\.fillGradient|ctx\.drawCenteredTextWithShadow/,
      `${name} must draw through GameDraw`);
  }
});

test('combat HUD is client-side only and default off in both launcher and mod', () => {
  const store = read('src/store.js');
  const config = read('mods-src/orange-visuals/src/main/java/com/ember/visuals/Config.java');
  // Новые элементы по умолчанию выключены: игрок сам решает, что включить.
  for (const field of ['targetHud', 'damageNumbers', 'combo', 'keystrokes', 'armorHud', 'totems',
    'breakProgress', 'hitRange', 'trajectory', 'blockOutline']) {
    assert.match(store, new RegExp(`${field}: false`), `${field} должен быть выключен по умолчанию`);
    assert.match(config, new RegExp(`public boolean ${field} = false`), `${field} в моде должен быть выключен`);
  }
  // Лаунчер пишет их в конфиг сборки: без этого настройки не доедут до игры.
  const mods = read('src/mods.js');
  for (const field of ['targetHud', 'damageNumbers', 'keystrokes', 'hitRange']) {
    assert.match(mods, new RegExp(`${field}: cfg.${field}`), `${field} должен попадать в orangevisuals.json`);
  }
});

test('combat HUD uses only own code and classic minecraft API', () => {
  for (const name of ['CombatHud', 'Combat', 'DamageNumbers', 'WorldFx']) {
    const src = read(`mods-src/orange-visuals/src/main/java/com/ember/visuals/${name}.java`);
    // Чужой код не копируем и не подключаем: только свои классы и ванильный API.
    assert.doesNotMatch(src, /soup|pulse|com\.soup/i, name);
    assert.match(src, /package com\.ember\.visuals;/, name);
  }
  // Миксин урона подключён, а мирового миксина больше нет: слой рисуется
  // событием Fabric (WorldRenderEvents), чтобы не зависеть от сигнатуры
  // WorldRenderer.render, которая меняется почти в каждой версии игры.
  const mixins = JSON.parse(read('mods-src/orange-visuals/src/main/resources/orangevisuals.mixins.json'));
  assert.ok(mixins.client.includes('LivingEntityMixin'));
  assert.ok(!mixins.client.includes('WorldRendererMixin'));
  const client = read('mods-src/orange-visuals/src/main/java/com/ember/visuals/OrangeVisualsClient.java');
  assert.match(client, /WorldRenderEvents\.AFTER_ENTITIES\.register/);
  // Неприменённый инжект не должен валить игру на чужой версии.
  assert.strictEqual(mixins.injectors.defaultRequire, 0);
});

test('world overlay does not depend on the WorldRenderer.render signature', () => {
  const dir = 'mods-src/orange-visuals/src/main/java/com/ember/visuals';
  assert.ok(!fs.existsSync(path.join(root, dir, 'mixin/WorldRendererMixin.java')),
    'миксин в WorldRenderer.render удалён: под Sodium он падал на несовпадении дескриптора');
  const fx = read(`${dir}/WorldFx.java`);
  // Вход — WorldRenderContext: матрицы, камера и тик-дельта приходят из события.
  assert.match(fx, /public static void render\(WorldRenderContext context\)/);
  assert.doesNotMatch(fx, /getEntityVertexConsumers\(\)/,
    'свои буферы не создаём: рисуем в consumers события');
  // Тик-дельта переименована в 1.21.5 (getTickDelta → getTickProgress).
  assert.match(fx, /\/\/#if mc125/);
  assert.match(fx, /getTickProgress\(false\)/);
});

test('every mixin handler is failure-tolerant', () => {
  const dir = 'mods-src/orange-visuals/src/main/java/com/ember/visuals/mixin';
  for (const name of fs.readdirSync(path.join(root, dir))) {
    if (!name.endsWith('.java')) continue;
    const src = read(`${dir}/${name}`);
    // target не должен совпасть с ванильным сигнатура-зависимым вызовом:
    // у каждого инжекта require = 0, кроме доступа к полю DrawContext.
    if (src.includes('@Inject')) {
      assert.match(src, /require = 0/, `${name}: инжект без require = 0 уронит игру при смене сигнатуры`);
    }
  }
});

test('preprocessor understands spaced negation markers', () => {
  // Регэксп задачи preprocessSources обязан принимать «//#if !legacy»:
  // раньше строка с пробелом перед «!» не распознавалась, и ветка оставалась
  // в сборке всегда — под 1.21.6 компилятор получал код старого API.
  const build = read('mods-src/orange-visuals/build.gradle');
  // Регэксп задачи preprocessSources должен допускать пробел перед «!».
  assert.ok(build.includes('/^\\s*\\/\\/#if\\s*(!?)\\s*(\\w+)\\s*$/'),
    'маркер препроцессора должен принимать и «//#if mc125», и «//#if !legacy»');
  const sources = fs.readdirSync(path.join(root, 'mods-src/orange-visuals/src/main/java/com/ember/visuals'));
  for (const name of sources.filter(n => n.endsWith('.java'))) {
    const src = read(`mods-src/orange-visuals/src/main/java/com/ember/visuals/${name}`);
    const opened = (src.match(/^\s*\/\/#if/gm) || []).length;
    const closed = (src.match(/^\s*\/\/#endif/gm) || []).length;
    assert.equal(opened, closed, `${name}: ветки //#if и //#endif должны быть сбалансированы`);
  }
});
