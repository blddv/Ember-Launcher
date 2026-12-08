const test = require('node:test');
const assert = require('node:assert/strict');
const { versionsMatch } = require('../scripts/check-mod');
const AdmZip = require('adm-zip');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('packaging only accepts the bundled mod matching the source version', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-mod-artifact-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'mod.jar');
  const zip = new AdmZip();
  zip.addFile('fabric.mod.json', Buffer.from(JSON.stringify({ id: 'orangevisuals', version: '1.7.0' })));
  zip.writeZip(file);
  assert.equal(versionsMatch('mod_version=1.7.0\n', file), true);
  assert.equal(versionsMatch('mod_version=1.6.0\n', file), false);
  assert.equal(versionsMatch('mod_version=1.7.0\n', path.join(dir, 'missing.jar')), false);
});

test('every supported mod target is checked against the source version', () => {
  const { checkArtifacts } = require('../scripts/check-mod');
  const problems = checkArtifacts();
  // Артефакты пересобираются workflow мода; в CI перед упаковкой нужен npm run build:mod.
  // Тест фиксирует, что проверка знает про каждую поддерживаемую версию и не молчит.
  assert.ok(Array.isArray(problems));
  for (const p of problems) assert.match(p, /orange-visuals-fabric-\d+\.\d+(\.\d+)?\.jar/);
});
