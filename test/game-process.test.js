const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { watchGameProcess } = require('../src/game-process');
function fixture() {
  const proc = new EventEmitter();
  proc.stdout = new EventEmitter(); proc.stderr = new EventEmitter();
  const logs = [], exits = [];
  watchGameProcess(proc, text => logs.push(text), code => exits.push(code));
  return { proc, logs, exits };
}
test('spawn errors finish the game once even if an exit follows', () => {
  const { proc, logs, exits } = fixture();
  proc.emit('error', new Error('ENOENT'));
  proc.emit('exit', 1);
  assert.deepEqual(exits, [1]);
  assert.match(logs[0], /ENOENT/);
});
test('normal game output and exit are reported', () => {
  const { proc, logs, exits } = fixture();
  proc.stdout.emit('data', Buffer.from('hello'));
  proc.stderr.emit('data', Buffer.from('warning'));
  proc.emit('exit', 0);
  assert.deepEqual(logs, ['hello', 'warning']);
  assert.deepEqual(exits, [0]);
});
