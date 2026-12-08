// Общий контроль дочернего игрового процесса: ошибка spawn может не сопровождаться exit.
function watchGameProcess(proc, onLog, onExit) {
  let finished = false;
  const finish = code => {
    if (finished) return;
    finished = true;
    onExit(typeof code === 'number' ? code : 1);
  };
  if (proc.stdout) proc.stdout.on('data', data => onLog(data.toString()));
  if (proc.stderr) proc.stderr.on('data', data => onLog(data.toString()));
  proc.on('error', error => { onLog(`Ошибка запуска: ${error.message}\n`); finish(1); });
  proc.on('exit', finish);
  return proc;
}
module.exports = { watchGameProcess };
