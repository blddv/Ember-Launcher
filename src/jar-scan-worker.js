// Один worker сохраняет кэш метаданных JAR между страницами поиска.
const { parentPort } = require('worker_threads');
const { scanJarsInDir } = require('./jar-scan');

parentPort.on('message', ({ id, dir }) => {
  try {
    parentPort.postMessage({ id, jars: scanJarsInDir(dir) });
  } catch (e) {
    parentPort.postMessage({ id, error: e.message || String(e) });
  }
});
