const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-orange-'));
process.env.EMBER_HOME = tmp;
// Минимальный jar на месте встроенного мода: тест проверяет логику синхронизации,
// а не артефакт сборки (его версию проверяет mod-artifact.test.js).
const AdmZip = require('adm-zip');
const jarDir = path.join(__dirname, '..', 'mods');
const jarPath = path.join(jarDir, 'orange-visuals-fabric-1.21.1.jar');
const hadJar = fs.existsSync(jarPath);
if (!hadJar) {
  fs.mkdirSync(jarDir, { recursive: true });
  const zip = new AdmZip();
  zip.addFile('fabric.mod.json', Buffer.from(JSON.stringify({
    id: 'orangevisuals', version: '0.0.0-test', depends: { minecraft: '~1.21.1' },
  })));
  zip.writeZip(jarPath);
}
const store = require('../src/store');
const instances = require('../src/instances');
const mods = require('../src/mods');
test.after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!hadJar) fs.rmSync(jarPath, { force: true });
});

test('presence defaults to off and updates the mod config without overwriting in-game settings', async () => {
  assert.equal(store.get('orangeVisuals').presenceEnabled, false);
  assert.equal(store.get('orangeVisuals').presenceUrl, '');
  const inst = { id: 'test-instance', loader: 'fabric', version: '1.21.1' };
  const gameDir = instances.getGameDir(inst);
  fs.mkdirSync(path.join(gameDir, 'mods'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'mods', 'fabric-api-local.jar'), 'fixture');
  fs.mkdirSync(path.join(gameDir, 'config'), { recursive: true });
  const file = path.join(gameDir, 'config', 'orangevisuals.json');
  fs.writeFileSync(file, JSON.stringify({ minimapSize: 192, presenceEnabled: false }));
  store.patch({ orangeVisuals: { presenceEnabled: true, presenceUrl: 'https://example.org/v1/presence',
    siteUrl: 'https://blddv.github.io/Ember-Launcher/' } });
  assert.equal((await mods.syncOrangeVisuals(inst)).active, true);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(saved.minimapSize, 192);
  assert.equal(saved.presenceEnabled, true);
  assert.equal(saved.presenceUrl, 'https://example.org/v1/presence');
  // Сайт EMBER уходит в конфиг мода: по нему открывается кнопка «Сайт» в игре.
  assert.equal(saved.siteUrl, 'https://blddv.github.io/Ember-Launcher/');
  store.patch({ orangeVisuals: { presenceEnabled: false } });
  await mods.syncOrangeVisuals(inst);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).presenceEnabled, false);
});

test('bundled mod version is read from the actual jar', () => {
  assert.match(mods.bundledVersion(), /^\d+\.\d+\.\d+/);
});
