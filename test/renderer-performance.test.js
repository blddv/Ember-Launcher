const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function script(name, context) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'renderer/js', name), 'utf8'), context, { filename: name });
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('boot renders local state without waiting for network requests', async () => {
  const pending = deferred();
  let renders = 0, listeners = 0;
  const EMB = {
    t: x => x, esc: x => x,
    state: { skins: {}, view: 'home' },
    i18n: { list: ['ru'], setLang() {} },
    events: { setupEvents() { listeners++; } },
    updateFlow: { applyAnimations() {}, applyLite() {} },
    actions: { refreshCurrentSkin: () => pending.promise },
    modals: { loadVersions: () => pending.promise },
    renderShell() { renders++; }, renderView() { renders++; },
  };
  const window = { EMB, ember: {
    info: async () => ({ language: 'ru' }),
    settings: { get: async () => ({}) },
    accounts: { list: async () => ({ accounts: [{ id: 'a' }], selected: 'a' }) },
    instances: { list: async () => ({ list: [], selected: null, runningId: null }) },
    game: { status: async () => ({ running: false }) },
    skins: { sources: () => pending.promise, catalog: () => pending.promise },
    music: { folder: () => pending.promise }, rust: { info: () => pending.promise },
  } };
  script('boot.js', { window, document: { body: { classList: { add() {} } } } });
  await tick();
  assert.equal(renders, 2);
  assert.equal(listeners, 1);
  assert.equal(EMB.state.account.id, 'a');
});

test('version loading updates an open modal without replacing its other fields; failure can be retried', async () => {
  const first = deferred();
  const second = deferred();
  let calls = 0, loaders = 0;
  const wrap = { innerHTML: '' }, create = { disabled: false };
  const EMB = {
    t: x => x, esc: x => x,
    state: { versions: [], versionsLoading: false, versionsError: '', modal: { type: 'new', platform: 'java', version: '', loader: 'fabric', name: 'typed' } },
    $: selector => selector === '#ni-version-wrap' ? wrap : selector === '[data-act="create-inst"]' ? create : null,
    releaseId() { return this.state.versions[0]?.id || ''; },
    modals: {}, views: {},
  };
  const window = { EMB, ember: { versions: () => (++calls === 1 ? first.promise : second.promise) } };
  script('views/instances.js', { window });
  EMB.modals.ensureLoaderList = () => { loaders++; };
  const request = EMB.modals.loadVersions();
  assert.equal(EMB.modals.loadVersions(), request);
  assert.equal(calls, 1);
  assert.equal(create.disabled, true);
  first.reject(new Error('offline'));
  await request;
  assert.match(wrap.innerHTML, /retry-versions/);
  assert.equal(create.disabled, true);
  const retry = EMB.modals.loadVersions();
  second.resolve([{ id: '1.21', type: 'release' }]);
  await retry;
  assert.equal(EMB.state.modal.version, '1.21');
  assert.equal(EMB.state.modal.name, 'typed');
  assert.equal(create.disabled, false);
  assert.equal(loaders, 1);
  assert.match(wrap.innerHTML, /1\.21/);
});

test('update progress changes only progress elements', () => {
  const value = {}, bar = { style: {} };
  const EMB = { t: x => x, state: { update: { progress: { received: 50, total: 200 } } }, $: s => s === '#update-progress-value' ? value : bar };
  script('update.js', { window: { EMB } });
  EMB.updateFlow.renderProgress();
  assert.equal(value.textContent, '25%');
  assert.equal(bar.style.width, '25%');
});
