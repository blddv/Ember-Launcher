const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-accounts-'));
process.env.EMBER_HOME = base;
test.after(() => fs.rmSync(base, { recursive: true, force: true }));
const handlers = {};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'electron') return { ipcMain: { handle: (name, handler) => { handlers[name] = handler; } } };
  return originalLoad.call(this, request, parent, isMain);
};
const { registerAccountsIpc } = require('../src/ipc-accounts');
Module._load = originalLoad;
const store = require('../src/store');
const auth = require('../src/auth');
registerAccountsIpc();

test('logout invalidates and removes the Ely.by account without leaking its token', async () => {
  const account = store.addAccount({ type: 'elyby', username: 'Test', uuid: 'logout-id', accessToken: 'secret' });
  const original = auth.elyLogout;
  let invalidated;
  auth.elyLogout = async value => { invalidated = value; };
  try {
    assert.equal(await handlers['accounts:logout'](null, account.id), true);
    assert.equal(invalidated.accessToken, 'secret');
    assert.equal(store.accountById(account.id), null);
  } finally { auth.elyLogout = original; }
});

test('removing an Ely.by account invalidates its session', async () => {
  const account = store.addAccount({ type: 'elyby', username: 'Test2', uuid: 'remove-id', accessToken: 'secret' });
  const original = auth.elyLogout;
  let invalidated;
  auth.elyLogout = async value => { invalidated = value; };
  try {
    assert.equal(await handlers['accounts:remove'](null, account.id), true);
    assert.equal(invalidated.id, account.id);
    assert.equal(store.accountById(account.id), null);
  } finally { auth.elyLogout = original; }
});
