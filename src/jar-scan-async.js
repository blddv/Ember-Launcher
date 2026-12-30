// Чтение метаданных больших сборок не должно блокировать Electron main.
const path = require('path');
const { Worker } = require('worker_threads');

let worker = null;
let nextId = 0;
const pending = new Map();

function getWorker() {
  if (worker) return worker;
  const current = new Worker(path.join(__dirname, 'jar-scan-worker.js'));
  worker = current;
  current.on('message', ({ id, jars, error }) => {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (!pending.size) current.unref();
    if (error) request.reject(new Error(error));
    else request.resolve(jars);
  });
  const failed = err => {
    if (worker !== current) return;
    worker = null;
    for (const request of pending.values()) request.reject(err);
    pending.clear();
  };
  current.on('error', failed);
  current.on('exit', code => failed(new Error(`JAR worker exited (${code})`)));
  current.unref();
  return current;
}

function scanJarsAsync(dir) {
  return new Promise((resolve, reject) => {
    try {
      const current = getWorker();
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      current.ref();
      try { current.postMessage({ id, dir }); }
      catch (e) {
        pending.delete(id);
        if (!pending.size) current.unref();
        reject(e);
      }
    } catch (e) { reject(e); }
  });
}

module.exports = { scanJarsAsync };
