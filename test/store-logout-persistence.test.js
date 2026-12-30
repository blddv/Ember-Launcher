const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-logout-'));
process.env.EMBER_HOME = dir;
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('removing the last loaded account does not restore an old encrypted blob on restart', () => {
  let store = require('../src/store');
  const acc = store.addAccount({ type: 'elyby', username: 'Test', uuid: 'xyz', accessToken: 'secret' });
  delete require.cache[require.resolve('../src/store')];
  store = require('../src/store');
  assert.ok(store.accountById(acc.id));
  store.removeAccount(acc.id);
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'launcher.json'), 'utf8'));
  assert.equal(Object.hasOwn(raw, 'accountsSecure'), false);
  delete require.cache[require.resolve('../src/store')];
  store = require('../src/store');
  assert.equal(store.accountById(acc.id), null);
});
