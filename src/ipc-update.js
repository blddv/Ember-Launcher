// IPC: автообновление лаунчера — проверка, загрузка, установка.
const { app, ipcMain, shell } = require('electron');
const path = require('path');
const store = require('./store');
const updater = require('./updater');
const http = require('./http');
const i18n = require('./i18n');
const { send } = require('./app-context');

function registerUpdateIpc() {
  ipcMain.handle('update:check', async () => {
    const token = store.get('githubToken') || '';
    try {
      return await updater.checkForUpdate(app.getVersion(), { token });
    } catch (e) {
      return { ok: false, error: http.humanizeError(e) };
    }
  });

  // Что произойдёт с файлом на этой машине: лаунчер показывает это до скачивания,
  // чтобы на Linux не обещать «установщик», которого для AppImage/tar.gz нет.
  ipcMain.handle('update:plan', (_e, assetName) => updater.planInstall({
    platform: process.platform,
    appImagePath: updater.detectAppImage({ execPath: process.execPath }),
    fileName: assetName || '',
    canElevate: updater.canElevate(),
  }));

  ipcMain.handle('update:download', async (_e, asset) => {
    const info = await updater.checkForUpdate(app.getVersion(), { token: store.get('githubToken') || '' });
    const r = await updater.downloadUpdate(asset, {
      checksums: info.checksums || '',
      onProgress: (received, total) => send('update:progress', { received, total }),
    });
    return { ok: true, ...r };
  });

  ipcMain.handle('update:install', async (_e, { file, assetName }) => {
    const appImagePath = updater.detectAppImage({ execPath: process.execPath });
    const r = updater.installUpdate({
      platform: process.platform,
      appImagePath,
      assetName: assetName || '',
      canElevate: updater.canElevate(),
    }, { file });
    // Ручной способ: показываем скачанный файл в проводнике, чтобы его не искали.
    // Это честнее, чем «открыть установщик», которого для AppImage/tar.gz не существует.
    if (r.ok && r.method === 'manual' && file) {
      try { await shell.openPath(path.dirname(file)); } catch (_) { /* нет проводника */ }
    }
    // После автоматической установки перезапускаем лаунчер, чтобы запустить новую версию
    if (r.ok && r.restart) {
      setTimeout(() => {
        try { app.relaunch(); } catch (_) { /* не получилось — пользователь перезапустит сам */ }
        app.exit(0);
      }, 1200);
    }
    return r;
  });
}

module.exports = { registerUpdateIpc };
