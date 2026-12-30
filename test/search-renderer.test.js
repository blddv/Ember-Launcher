const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}
const tick = () => new Promise(r => setImmediate(r));
function setup() {
  const calls = [], states = [];
  let instance = { id: 'one', version: '1.21', loader: 'fabric' };
  const EMB = {
    t: (key, v) => v ? key.replace('{n}', v.n) : key,
    esc: x => String(x), icon: () => '', fmt: x => String(x),
    state: { view: 'mods', search: { source: 'modrinth', kind: 'mod', query: '', items: [], hasMore: false, loading: false, error: '', onlySameVersion: true, seq: 0 } },
    SOURCES: [{ id: 'modrinth', platform: 'java' }, { id: 'link', platform: 'any' }],
    selectedInst: () => instance, hasLoader: i => !!i, isRust: () => false,
    $: () => null,
  };
  const window = { EMB, ember: {
    search: (source, opts) => { const d = deferred(); calls.push({ source, opts, ...d }); return d.promise; },
    mods: { states: () => { const d = deferred(); states.push(d); return d.promise; } },
  } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../renderer/js/search.js'), 'utf8'), { window }, { filename: 'search.js' });
  return { EMB, calls, states, setInstance: value => { instance = value; } };
}

test('fresh searches invalidate stale results, including a switch to link', async () => {
  const { EMB, calls } = setup();
  const first = EMB.search.run(true);
  EMB.state.search.source = 'link';
  await EMB.search.run(true);
  calls[0].resolve({ items: [{ id: 'stale', source: 'modrinth', kind: 'mod' }], hasMore: false });
  await first;
  assert.equal(EMB.state.search.items.length, 0);
  assert.equal(EMB.state.search.loading, false);
});

test('results are reusable only for identical filters, instance and query', async () => {
  const { EMB, calls } = setup();
  const run = EMB.search.run(true);
  calls[0].resolve({ items: [{ id: 'a', source: 'modrinth', kind: 'mod' }], hasMore: false });
  await run;
  assert.equal(EMB.search.canReuse(), true);
  EMB.state.search.query = 'sodium';
  assert.equal(EMB.search.canReuse(), false);
});

test('late installed-state replies cannot overwrite a newer request or instance', async () => {
  const { EMB, states, setInstance } = setup();
  EMB.state.search.items = [{ source: 'modrinth', id: 'a', kind: 'mod' }];
  const old = EMB.search.refreshInstalled();
  const current = EMB.search.refreshInstalled();
  states[1].resolve({ 'modrinth:a': 'outdated' });
  assert.equal(await current, true);
  states[0].resolve({ 'modrinth:a': 'current' });
  assert.equal(await old, false);
  assert.equal(EMB.state.installStates['modrinth:a'], 'outdated');
  const stale = EMB.search.refreshInstalled();
  setInstance({ id: 'two' });
  states[2].resolve({ 'modrinth:a': 'current' });
  assert.equal(await stale, false);
  await tick();
});

test('installed-state refresh patches actions without rebuilding the grid', async () => {
  const { EMB, states } = setup();
  EMB.state.search.items = [{ source: 'modrinth', id: 'a', kind: 'mod', title: 'Alpha' }];
  const classes = {};
  const action = { innerHTML: '' };
  const grid = { children: [{ dataset: { idx: '0' }, classList: { toggle: (k, v) => { classes[k] = v; } }, querySelector: () => action }] };
  EMB.$ = s => s === '#grid' ? grid : null;
  EMB.search.renderResults = () => { throw new Error('unexpected full redraw'); };
  EMB.search.refreshStates(0);
  states[0].resolve({ 'modrinth:a': 'current' });
  await tick();
  assert.equal(classes.installed, true);
  assert.match(action.innerHTML, /disabled/);
});
