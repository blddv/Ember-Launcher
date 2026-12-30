const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
test('skin management is no longer reachable or loaded in the launcher UI', () => {
  assert.doesNotMatch(read('renderer/index.html'), /views\/skins\.js/);
  assert.doesNotMatch(read('renderer/js/model.js'), /id: 'skins'/);
  assert.doesNotMatch(read('renderer/js/views/account.js'), /account-skins/);
  assert.doesNotMatch(read('renderer/js/boot.js'), /ember\.skins/);
  assert.doesNotMatch(read('preload.js'), /skins:/);
  assert.doesNotMatch(read('main.js'), /registerSkinsIpc/);
});
