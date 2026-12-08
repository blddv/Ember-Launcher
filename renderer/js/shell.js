(() => {
// Каркас лаунчера: верхняя панель с вкладками, рабочая область и строка состояния.
const EMB = (window.EMB = window.EMB || {});
const { t } = EMB;

// Раскладка навигации: 'top' — вкладки в верхней панели (по умолчанию),
// 'left' — боковая колонка, как в ранних сборках. Выбор хранится в настройках
// (navLayout) и применяется без перезапуска.
EMB.navLayout = function navLayout() {
  const s = (EMB.state.settings || {});
  return s.navLayout === 'left' ? 'left' : 'top';
};

EMB.renderShell = function renderShell() {
  const items = EMB.NAV.flatMap(g => g.items);
  const layout = EMB.navLayout();
  const active = it => (EMB.state.view === it.id ? 'active' : '');
  const navHTML = items.map(it => `
      <button class="topnav-item ${active(it)}" data-nav="${it.id}" title="${t(it.label)}">
        ${EMB.icon(it.icon)} <span>${t(it.short || it.label)}</span>
      </button>`).join('');
  // В боковом режиме вкладки идут группами с подписями, как раньше
  const groupHTML = EMB.NAV.map(g => `
      <div class="nav-label">${t(g.group)}</div>
      ${g.items.map(it => `
        <button class="nav-item ${active(it)}" data-nav="${it.id}" title="${t(it.label)}">
          ${EMB.icon(it.icon)} <span>${t(it.label)}</span>
        </button>`).join('')}`).join('');

  EMB.$('#app').innerHTML = `
    <header class="launcher-bar">
      <div class="lb-brand" title="EMBER Launcher">
        <span class="lb-logo"><img src="../assets/icon.png" alt=""></span>
        <b>EMBER</b>
        <span class="lb-ver">${EMB.state.info ? 'v' + EMB.esc(EMB.state.info.version) : ''}</span>
      </div>
      ${layout === 'top' ? `<nav class="topnav" aria-label="${t('Вкладки')}">${navHTML}</nav>` : ''}
      <div class="lb-spacer"></div>
      <div class="win-controls">
        <button class="bar-btn" data-act="nav-layout" title="${t('Вкладки: слева или сверху')}">${EMB.icon('menu')}<span>${t('Вид')}</span></button>
        <button class="bar-btn" data-act="palette" title="${t('Командная палитра (Ctrl+K)')}">${EMB.icon('cmd')}<span>${t('Поиск')}</span><kbd>Ctrl K</kbd></button>
        <span class="win-sep"></span>
        <button data-act="win-min" title="${t('Свернуть')}">${EMB.icon('min')}</button>
        <button data-act="win-max" title="${t('Развернуть')}">${EMB.icon('max')}</button>
        <button data-act="win-close" class="close" title="${t('Закрыть')}">${EMB.icon('close')}</button>
      </div>
    </header>
    ${layout === 'left' ? `<aside class="sidebar">
      <nav>${groupHTML}</nav>
      <div class="sidebar-foot" id="sidebar-foot"></div>
    </aside>` : ''}
    <main class="main">
      <div class="view" id="view"></div>
      <div id="busy"></div>
    </main>
    <footer class="statusbar">
      <div class="sb-left" id="sb-account"></div>
      <div class="sb-right">
        <button class="sb-btn" data-act="open-tg" title="Telegram: t.me/EmberLauncher">Telegram</button>
        <button class="sb-btn" data-act="open-ds" title="Discord: discord.gg/Wpr5kBxUM">Discord</button>
        <span class="sb-ver">${t('Minecraft · Fabric · Quilt · Forge · NeoForge · Rust')}</span>
        <span class="sb-credit">${t('Created by: BlaDDEv | SaBL team')}</span>
      </div>
    </footer>`;
  // Режим раскладки — классом на корне: по нему CSS выбирает сетку с боковой
  // колонкой. Именно класс, а не data-атрибут: [data-nav] — это вкладки,
  // и обработчик клика принял бы панель за навигацию.
  const root = EMB.$('#app');
  root.classList.remove('nav-top', 'nav-left');
  root.classList.add(`nav-${layout}`);
  EMB.renderSidebarFoot();
};

EMB.renderSidebarFoot = function renderSidebarFoot() {
  const host = EMB.$('#sb-account');
  if (!host) return;
  const a = EMB.state.account;
  const list = EMB.state.accounts || [];
  const initial = a ? EMB.esc(a.username[0].toUpperCase()) : '?';
  // В строке состояния — только аккаунт: переключение точек, как в списке вкладок
  host.innerHTML = `
    <button class="sb-account ${list.length > 1 ? 'switchable' : ''}" data-act="go-account" title="${t('Открыть вкладку «Аккаунт»')}">
      <span class="avatar sm">${initial}</span>
      <b>${a ? EMB.esc(a.username) : t('Не выбран')}</b>
      <span class="sb-acc-type">${a ? EMB.accTypeLabel(a.type) : t('Войдите во вкладке «Аккаунт»')}</span>
    </button>
    ${list.length > 1 ? `<span class="acc-dots">${list.map(x => `<i class="${x.id === EMB.state.selectedAccountId ? 'on' : ''}" data-act="acc-dot" data-id="${EMB.esc(x.id)}" title="${EMB.esc(x.username)}"></i>`).join('')}</span>` : ''}`;
};

EMB.setView = function setView(v) {
  // Вырезанный раздел нельзя открыть даже по прямой ссылке (data-nav/go-*):
  // логика остаётся, но интерфейса нет, пока EMB.FEATURES.rust выключен.
  if (v === 'rust' && !EMB.featureOn('rust')) v = 'home';
  EMB.state.view = v;
  // Подсветка есть в обеих раскладках: вкладки сверху (.topnav-item) и колонка
  // слева (.nav-item). Раньше обновлялись только верхние, и в боковом режиме
  // «загоралась» лишь та вкладка, на которую кликнули.
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === v));
  // Не создаём устаревшие сотни карточек непосредственно перед новым поиском.
  if (v === 'mods' && !EMB.search.canReuse()) {
    EMB.state.search.items = [];
    EMB.state.search.loading = EMB.state.search.source !== 'link';
  }
  EMB.renderView();
  if (v === 'mods') {
    if (EMB.search.canReuse()) EMB.search.refreshStates(EMB.state.search.seq);
    else EMB.search.run(true);
  }
  if (v === 'screens') EMB.loadScreens();
  if (v === 'rust') EMB.rustView.loadPage();
};

EMB.renderView = function renderView() {
  const el = EMB.$('#view');
  if (!el) return;
  if (EMB.search.observer) { EMB.search.observer.disconnect(); EMB.search.observer = null; }
  const views = EMB.views;
  el.innerHTML = views[EMB.state.view]();
  el.scrollTop = 0;
  EMB.renderBusy();
  if (EMB.state.view === 'mods') { EMB.search.renderResults(); EMB.search.setupInfinite(); }
  if (EMB.state.view === 'home') {
    const log = EMB.$('#console');
    if (log) { log.textContent = EMB.state.logs.slice(-20000); log.scrollTop = log.scrollHeight; }
  }
};

EMB.renderBusy = function renderBusy() {
  const busy = EMB.$('#busy');
  if (busy) {
    busy.innerHTML = EMB.state.progress && EMB.state.view !== 'home'
      ? `<div class="busy-pill">${EMB.progressHTML(EMB.state.progress)}</div>`
      : '';
  }
  const hp = EMB.$('#home-progress');
  if (hp) hp.innerHTML = EMB.progressHTML(EMB.state.progress);
};
})();
