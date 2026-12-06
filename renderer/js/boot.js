(() => {
// Запуск интерфейса: подготовка состояния и первичная отрисовка.
const EMB = (window.EMB = window.EMB || {});
const { t } = EMB;

async function boot() {
  EMB.state.info = await window.ember.info();
  // Язык интерфейса из main-процесса (сохраняется в настройках)
  if (EMB.state.info.language && EMB.i18n.list.includes(EMB.state.info.language)) {
    EMB.i18n.setLang(EMB.state.info.language, false);
  }
  // Под Linux/KDE отключаем -webkit-app-region: drag и двигаем окно из main-процесса
  if (EMB.state.info.windowDrag === 'js') {
    document.body.classList.add('js-drag');
    EMB.events.setupManualWindowDrag();
  }
  // Явный opt-in в нативный Wayland: на Electron 31 под KWin ввод может пропасть
  if (EMB.state.info.ozone === 'wayland' || EMB.state.info.ozone === 'auto') {
    EMB.toast(t('Запущено под Wayland: если мышь не работает, добавьте --ozone-platform=x11'), 'err');
  }
  // Только локальные данные нужны для первого кадра. Сетевые запросы не
  // должны задерживать окно при медленном соединении или отсутствии сети.
  const [settings, accounts, r, st] = await Promise.all([
    window.ember.settings.get(), window.ember.accounts.list(),
    window.ember.instances.list(), window.ember.game.status(),
  ]);
  EMB.state.settings = settings;
  EMB.state.accounts = accounts.accounts || [];
  EMB.state.selectedAccountId = accounts.selected || null;
  EMB.state.account = EMB.state.accounts.find(a => a.id === EMB.state.selectedAccountId) || null;
  EMB.updateFlow.applyAnimations();
  EMB.updateFlow.applyLite();
  EMB.state.instances = r.list;
  EMB.state.selected = r.selected;
  EMB.state.runningId = r.runningId;
  EMB.state.running = st.running;
  EMB.events.setupEvents();
  EMB.renderShell();
  EMB.i18n.shellReady = true;
  EMB.renderView();

  window.ember.music.folder().then(folder => {
    if (!EMB.state.musicFolder) EMB.state.musicFolder = folder;
    const input = EMB.$('#music-folder');
    if (input && !input.value) input.value = EMB.state.musicFolder;
  }).catch(() => {});
  EMB.modals.loadVersions();
  // Платформы Rust нужны модалке новой сборки: грузим в фоне, интерфейс не ждёт
  window.ember.rust.info().then(list => {
    EMB.state.rustInfo = list;
    if (EMB.state.view === 'rust') EMB.renderView();
  }).catch(() => {});
}

boot().catch(err => {
  document.getElementById('app').innerHTML = `<div style="padding:40px;color:#FFB2B2">${t('Ошибка запуска: {msg}', { msg: EMB.esc(err.message) })}</div>`;
});
})();
