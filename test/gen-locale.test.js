const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
test('locale generator resolves the reference dictionary relative to the project, not the current directory', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-locale-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.json'), output = path.join(dir, 'out.js');
  fs.writeFileSync(input, JSON.stringify({ 'Аккаунт': 'Account test' }));
  execFileSync(process.execPath, [path.join(__dirname, '../gen_locale.js'), 'xx', 'Test', input, output], { cwd: dir });
  assert.equal(require(output)['Аккаунт'], 'Account test');
});
