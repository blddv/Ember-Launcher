// IPC: общие настройки приложения, папка данных, окно, диалоги, файлы.
const { app, ipcMain, dialog, shell, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { dirs, defaultBase, readBootstrap } = require('./paths');
const store = require('./store');
const { publicSettings, editableSettings } = require('./settings-public');
const mods = require('./mods');
const instances = require('./instances');
const rust = require('./rust');
const updater = require('./updater');
const providers = require('./providers');
const i18n = require('./i18n');
const { ctx } = require('./app-context');
const { relocate } = require('./relocate');
const { getLinuxBackend, normalizeBackend, relaunchArgs } = require('./linux-backend');

function registerAppIpc() {
  ipcMain.handle('app:info', () => {
    const backend = getLinuxBackend();
    return {
      version: app.getVersion(),
      base: dirs.base,
      isCustom: !!readBootstrap().dataDir,
      platform: process.platform,
      // 'js' — окно двигаем сами (X11), 'native' — CSS drag-регион (Wayland и другие ОС)
      windowDrag: backend.mode,
      // Фактический бэкенд окна: 'wayland' | 'x11' | 'native' (не Linux)
      ozone: backend.ozone,
      // Как Electron стартовал и какие бэкенды доступны в этой сессии
      ozoneSession: backend.actual,
      ozoneAvailable: backend.availability,
      electron: process.versions.electron,
      bundledMod: mods.SUPPORTED_VERSIONS,
      bundledModVersion: mods.bundledVersion(),
      modTargets: mods.MOD_TARGETS,
      modBuilds: Object.keys(mods.BUILDS),
      loaders: instances.LOADERS,
      javaLoaders: instances.JAVA_LOADERS,
      rustPlatforms: rust.list(),
      releaseRepo: updater.GITHUB_REPO,
      language: i18n.lang(),
      languages: i18n.langs(),
    };
  });

  // Смена оконного бэкенда (Linux): Ozone-платформу Electron выбирает до
  // запуска JS, поэтому настройка применяется перезапуском лаунчера.
  ipcMain.handle('linux:setBackend', (_e, value) => {
    const next = normalizeBackend(value) || 'auto';
    if (process.platform !== 'linux') return { restarted: false, backend: next, error: '' };
    const backend = getLinuxBackend();
    if (next === 'wayland' && !backend.availability.wayland) {
      return { restarted: false, backend: next, error: i18n.t('Wayland не найден в этой сессии (нет WAYLAND_DISPLAY)') };
    }
    if (next === 'x11' && !backend.availability.x11) {
      return { restarted: false, backend: next, error: i18n.t('X11 не найден в этой сессии (нет DISPLAY)') };
    }
    // Перезапуск лаунчера не должен терять запущенную игру: её процесс
    // остался бы без лаунчера и без кнопки «Остановить».
    if (ctx.running) {
      return { restarted: false, backend: next, error: i18n.t('Сначала закройте игру: смена бэкенда перезапускает лаунчер') };
    }
    const previous = normalizeBackend(store.get('linuxBackend')) || 'auto';
    store.set('linuxBackend', next); // set() сам сохраняет launcher.json
    if (next === previous) return { restarted: false, backend: next, error: '' };
    setTimeout(() => {
      try {
        app.relaunch({ args: relaunchArgs(next) });
        app.exit(0);
      } catch (e) {
        // Перезапуск не удался: настройка сохранена и применится при следующем
        // запуске лаунчера вручную.
        console.error(i18n.t('Не удалось перезапустить лаунчер с нужным Ozone-бэкендом:'), e);
      }
    }, 250);
    return { restarted: true, backend: next, error: '' };
  });

  ipcMain.handle('dataDir:change', async () => {
    const r = await dialog.showOpenDialog(ctx.win, {
      title: i18n.t('Выберите папку для данных EMBER'),
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: dirs.base,
    });
    if (r.canceled || !r.filePaths[0]) return { cancelled: true };
    return relocate(path.join(r.filePaths[0], '.ember'));
  });
  ipcMain.handle('dataDir:reset', () => relocate(defaultBase()));

  // Токены аккаунтов интерфейсу не отдаются: в окно уходит только ник, UUID и тип
  ipcMain.handle('settings:get', () => publicSettings(store.get(), store.activeAccount()));
  ipcMain.handle('settings:save', (_e, patch) => {
    const safePatch = editableSettings(patch);
    store.patch(safePatch);
    if (safePatch.language) i18n.setLang(safePatch.language);
    // Тумблер статистики переключаем сразу, без перезапуска лаунчера.
    if (safePatch.usage) require('./usage').refresh();
    return publicSettings(store.get(), store.activeAccount());
  });

  ipcMain.handle('clipboard:copy', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  // Файл показываем в файловом менеджере (showItemInFolder), а не «открываем»:
  // openPath для AppImage/скрипта запускает его, а не открывает папку — на Linux
  // такой запуск ещё и блокируется «security reasons». Папку открываем как раньше.
  ipcMain.handle('files:open', (_e, p) => {
    const target = String(p || '');
    if (!target) return 'Путь не указан';
    try {
      if (fs.existsSync(target) && fs.statSync(target).isFile()) {
        shell.showItemInFolder(target);
        return '';
      }
    } catch (_) { /* ниже обычное открытие */ }
    return shell.openPath(target);
  });
  ipcMain.handle('shell:url', (_e, url) => shell.openExternal(url));

  ipcMain.handle('dialog:image', async () => {
    const r = await dialog.showOpenDialog(ctx.win, {
      title: i18n.t('Картинка для обложки'),
      properties: ['openFile'],
      filters: [{ name: i18n.t('Изображения'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }],
    });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  });
  ipcMain.handle('dialog:java', async () => {
    const r = await dialog.showOpenDialog(ctx.win, {
      title: i18n.t('Выберите java.exe'),
      properties: ['openFile'],
      filters: [{ name: 'Java', extensions: ['exe'] }, { name: i18n.t('Все файлы'), extensions: ['*'] }],
    });
    return r.canceled ? null : r.filePaths[0];
  });
}

module.exports = { registerAppIpc };
