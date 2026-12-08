const test = require('node:test');
const assert = require('node:assert/strict');
const { publicSettings, editableSettings } = require('../src/settings-public');

test('settings IPC response never exposes account tokens or stored encrypted blobs', () => {
  const account = { id: 'a', username: 'Test', type: 'microsoft', uuid: 'u', accessToken: 'ACCESS', msRefreshToken: 'REFRESH' };
  const data = { accounts: [account], accountsSecure: 'BLOB', clientToken: 'CLIENT', ram: 4096, githubToken: 'USER_SETTING' };
  const result = publicSettings(data, account);
  assert.deepEqual(result.accounts, [{ id: 'a', username: 'Test', type: 'microsoft', uuid: 'u' }]);
  assert.deepEqual(result.account, result.accounts[0]);
  assert.doesNotMatch(JSON.stringify(result), /ACCESS|REFRESH|BLOB|CLIENT/);
  assert.equal(result.githubToken, 'USER_SETTING');
  assert.equal(data.accounts[0].accessToken, 'ACCESS');
});

test('settings IPC cannot replace accounts or instance records', () => {
  assert.deepEqual(editableSettings({ ram: 1024, language: 'en', accounts: [], selectedAccount: 'x', clientToken: 'bad', instances: [], selectedInstance: 'x' }), { ram: 1024, language: 'en' });
});
