const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { scanJarsAsync } = require('../src/jar-scan-async');

function jar(file, id, version) {
  const zip = new AdmZip();
  zip.addFile('fabric.mod.json', Buffer.from(JSON.stringify({ id, version })));
  zip.writeZip(file);
}

test('worker scans jars, handles changes and concurrent directories', async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-jars-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const a = path.join(base, 'a'), b = path.join(base, 'b');
  fs.mkdirSync(a); fs.mkdirSync(b);
  jar(path.join(a, 'alpha-1.jar'), 'alpha_mod', '1');
  jar(path.join(b, 'beta-1.jar.disabled'), 'beta_mod', '1');
  const [first, other] = await Promise.all([scanJarsAsync(a), scanJarsAsync(b)]);
  assert.deepEqual(first.map(x => x.ids[0]), ['alpha_mod']);
  assert.deepEqual(other.map(x => x.ids[0]), ['beta_mod']);
  assert.equal(other[0].name, 'beta-1.jar');
  fs.unlinkSync(path.join(a, 'alpha-1.jar'));
  jar(path.join(a, 'gamma-2.jar'), 'gamma_mod', '2');
  const next = await scanJarsAsync(a);
  assert.deepEqual(next.map(x => x.ids[0]), ['gamma_mod']);
  // A replaced file with the same name must not keep stale metadata.
  const changed = path.join(a, 'gamma-2.jar');
  jar(changed, 'new_gamma_identifier', '3');
  assert.deepEqual((await scanJarsAsync(a))[0].ids, ['new_gamma_identifier']);
  assert.deepEqual(await scanJarsAsync(path.join(base, 'missing')), []);
});

test('jar scan runs without blocking the main event loop', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-many-jars-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (let i = 0; i < 250; i++) jar(path.join(dir, `mod-${i}.jar`), `m${i}`, '1');
  const work = scanJarsAsync(dir);
  let finished = false;
  work.then(() => { finished = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(finished, false);
  assert.equal((await work).length, 250);
});
