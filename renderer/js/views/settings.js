(() => {
// Вкладка «Настройки»: производительность, окно, источники, обновления,
// Orange Visuals, папка данных и выбор языка интерфейса.
const EMB = (window.EMB = window.EMB || {});
const { t } = EMB;

// Генератор разметки настроек Orange Visuals.
// Всё, что показывает экран настроек, описано в renderer/js/orange-settings.js:
// здесь только раскладка по колонкам и группам. Новое поле мода появляется
// в лаунчере без правки вёрстки.
const sw = (id, label, desc, checked) => `
    <div class="switch">
      <div class="lbl"><b>${label}</b><span>${desc}</span></div>
      <label class="toggle"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><span class="track"></span></label>
    </div>`;

EMB.ovSettingsHtml = function ovSettingsHtml(ov, context = {}) {
  const t = EMB.t;
  const map = EMB.orange;
  const version = context.version || '';
  const fields = map.forModVersion(version);
  const fmtNum = v => (Math.round(v * 100) / 100).toString();

  const toggle = (key, label, checked, hint) => `
    <label class="ov-toggle" title="${EMB.esc(hint || '')}"><input type="checkbox" id="ov-${key}" ${checked ? 'checked' : ''}><span class="box"></span><span>${EMB.esc(t(label))}</span></label>`;

  const number = (f, value) => {
    const id = `ov-${f.key}`;
    const isEnum = Array.isArray(f.values);
    if (isEnum && f.values.every(x => typeof x[0] === 'string')) {
      return `
    <div class="switch">
      <div class="lbl"><b>${EMB.esc(t(f.label))}</b><span>${EMB.esc(t(f.hint || ''))}</span></div>
      <select class="input" id="${id}" style="width:150px">
        ${f.values.map(([v, l]) => `<option value="${EMB.esc(v)}" ${String(value) === String(v) ? 'selected' : ''}>${EMB.esc(t(l))}</option>`).join('')}
      </select>
    </div>`;
    }
    if (isEnum) {
      return `
    <div class="switch">
      <div class="lbl"><b>${EMB.esc(t(f.label))}</b><span>${EMB.esc(t(f.hint || ''))}</span></div>
      <select class="input" id="${id}" style="width:150px">
        ${f.values.map(([v, l]) => `<option value="${v}" ${Number(value) === Number(v) ? 'selected' : ''}>${EMB.esc(t(l))}</option>`).join('')}
      </select>
    </div>`;
    }
    const pct = f.max <= 1.5;
    return `
    <div class="slider-field"><label title="${EMB.esc(t(f.hint || ''))}">${EMB.esc(t(f.label))}</label>
      <input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step}" value="${fmtNum(value)}">
      <b id="${id}-val">${EMB.esc(pct ? `${Math.round(value * 100)}%` : fmtNum(value))}</b>
      <input type="hidden" id="${id}-unit" value="${pct ? 100 : 1}">
    </div>`;
  };

  // Поле рисуется по типу; зависимое поле гаснет, если его родитель выключен.
  const field = (f, all) => {
    const value = ov[f.key] !== undefined ? ov[f.key] : f.def;
    const off = f.rel && !all[f.rel];
    const html = f.type === 'bool' ? toggle(f.key, f.label, value, f.hint) : number(f, value);
    return off ? `<div class="ov-off" data-rel="${f.rel}">${html}</div>` : html;
  };

  const group = g => fields.filter(f => f.group === g && !map.CUSTOM_UI.has(f.key) && !f.keysOnly);
  const togglesOf = g => group(g).filter(f => f.type === 'bool');
  const slidersOf = g => group(g).filter(f => f.type !== 'bool');

  const keys = `
    <div class="ov-keys">
      ${map.KEYS.filter(k => fields.some(f => f.key === k[0])).map(([k, label]) => {
        const code = ov[k] !== undefined ? ov[k] : (map.byKey(k) || {}).def;
        return `<button class="btn small" id="ov-key-${k}" data-code="${code}" data-act="ov-key" data-field="${k}">${EMB.esc(t(`${label}: {name}`, { name: EMB.state.keyCapture === k ? t('нажмите клавишу…') : EMB.glfwName(code) }))}</button>`;
      }).join('')}
    </div>`;

  // Порядок панелей: перетаскивание вверх/вниз меняет, как HUD рисует блоки.
  const order = Array.isArray(ov.panelOrder) && ov.panelOrder.length ? ov.panelOrder : map.DEFAULT_PANEL_ORDER;
  const panelRows = order.map((name, i) => {
    const label = (map.PANELS.find(p => p[0] === name) || [name, name])[1];
    return `<div class="ov-panel-row" data-panel="${name}">
      <span>${EMB.esc(t(label))}</span>
      <span class="row" style="gap:4px">
        <button class="btn small" data-act="ov-panel-up" data-panel="${name}" ${i === 0 ? 'disabled' : ''} title="${t('Выше')}">↑</button>
        <button class="btn small" data-act="ov-panel-down" data-panel="${name}" ${i === order.length - 1 ? 'disabled' : ''} title="${t('Ниже')}">↓</button>
      </span>
    </div>`;
  }).join('');

  return `
        <div class="ov-grid">
          <div class="ov-col">
            <div class="ov-title">${t('Мод и тема')}</div>
            ${group('core').map(f => field(f, ov)).join('')}
            <div class="ov-title" style="margin-top:16px">${t('Клавиши')}</div>
            ${keys}
            <div class="hint">${t('Нажмите кнопку, затем нужную клавишу. Esc — отмена. Короткое нажатие клавиши меню открывает меню в игре; карта и метка работают в мире.')}</div>

            <div class="ov-title" style="margin-top:16px">${t('Панели HUD')}</div>
            <div class="hint" style="margin:-4px 0 8px">${t('Порядок блоков в углу экрана. Уберите галочку выше — блок исчезнет.')}</div>
            <div class="ov-panels">${panelRows}</div>
            <div class="row" style="margin-top:8px"><button class="btn small" data-act="ov-panel-reset">${t('Порядок по умолчанию')}</button></div>
          </div>

          <div class="ov-col">
            <div class="ov-title">${t('HUD')}</div>
            <div class="ov-toggles">${togglesOf('hud').map(f => field(f, ov)).join('')}</div>
            ${slidersOf('hud').map(f => field(f, ov)).join('')}

            <div class="ov-title" style="margin-top:16px">${t('Бой и PvP')}</div>
            <div class="hint" style="margin:-4px 0 8px">${t('Как в визуалах Soup и Pulse: карточка цели, числа урона, клавиши и дальность удара. Всё считается на клиенте и не даёт преимущества в игре.')}</div>
            <div class="ov-toggles">${togglesOf('combat').map(f => field(f, ov)).join('')}</div>
          </div>

          <div class="ov-col">
            <div class="ov-title">${t('Визуал и прицел')}</div>
            <div class="ov-toggles">${togglesOf('visual').map(f => field(f, ov)).join('')}</div>
            ${slidersOf('visual').map(f => field(f, ov)).join('')}

            <div class="ov-title" style="margin-top:16px">${t('Карта и метки')}</div>
            <div class="ov-toggles">${togglesOf('map').map(f => field(f, ov)).join('')}</div>
            ${slidersOf('map').map(f => field(f, ov)).join('')}

            <div class="ov-title" style="margin-top:16px">${t('Музыка')}</div>
            <div class="ov-toggles">${togglesOf('music').map(f => field(f, ov)).join('')}</div>
            ${slidersOf('music').map(f => field(f, ov)).join('')}
            <div class="field" style="margin-top:10px"><label>${t('Папка с музыкой')}</label>
              <div class="row" style="flex-wrap:nowrap">
                <input id="music-folder" class="input grow mono" value="${EMB.esc(ov.musicFolder || EMB.state.musicFolder || '')}" readonly>
                <button class="btn" data-act="pick-music">${t('Выбрать…')}</button>
              </div>
              <div class="hint">${t('mp3, ogg, wav. Вложенные папки тоже читаются (до трёх уровней).')}</div>
            </div>

            <div class="ov-title" style="margin-top:16px">${t('Метки игроков EMBER')}</div>
            <div class="ov-toggles">${fields.filter(f => f.key === 'presenceEnabled').map(f => field(f, ov)).join('')}</div>
            <div class="field" style="margin-top:10px"><label>${t('HTTPS-адрес сервиса')}</label>
              <input class="input" id="ov-presence-url" placeholder="https://ember-launcher-site.vercel.app/api/presence" value="${EMB.esc(ov.presenceUrl || '')}" spellcheck="false">
              <div class="hint">${t('На Vercel нужен адрес вида https://проект.vercel.app/api/presence: релей — это функция, а не сайт. Изменения — со следующего запуска игры.')}</div>
            </div>

            <div class="ov-title" style="margin-top:16px">${t('Статистика и обращения')}</div>
            ${toggle('usage', t('Отправлять статистику'), context.usageOn === true, t('Раз в две минуты уходят случайный идентификатор установки и флаги «играю» и «Orange Visuals включён». По умолчанию выключено'))}
            <div class="hint">${t('Раз в две минуты уходит только случайный идентификатор установки и флаги «играю» и «Orange Visuals включён» — на сайт со счётчиками. Никаких аккаунтов, UUID и серверов. По умолчанию выключено.')}</div>
            <div class="row" style="margin-top:10px">
              <button class="btn" data-act="open-stats-site">${EMB.icon('ext')} ${t('Открыть сайт и написать об ошибке')}</button>
            </div>
            <div class="hint">${t('Там же форма обращений: ответ администратора появится в списке и исчезнет через двое суток после ответа.')}</div>
          </div>
        </div>`;
};

EMB.views = EMB.views || {};

EMB.views.settings = function viewSettings() {
  const s = EMB.state.settings;
  const ov = s.orangeVisuals;
  const perf = s.perf || { preset: 'standard', installMods: true };
  const version = EMB.state.info && EMB.state.info.bundledModVersion || '';
  const parts = version.split('.').map(Number);
  const presenceAvailable = parts.length >= 2 && (parts[0] > 1 || (parts[0] === 1 && parts[1] >= 7));
  const usageOn = !!(s.usage && s.usage.telemetry === true);
  const OV_THEMES = [['ember', 'EMBER'], ['midnight', 'Полночь'], ['mint', 'Мята'], ['mono', 'Моно']];
  const ovToggle = (id, label, checked) => `
    <label class="ov-toggle"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><span class="box"></span><span>${label}</span></label>`;
  const targets = (EMB.state.info && EMB.state.info.modTargets) || [];
  const built = new Set((EMB.state.info && EMB.state.info.modBuilds) || []);
  const ovStatus = `
    <div class="ov-status">
      <div class="ov-status-main">
        <span class="chip ${version && parts.length >= 2 && (parts[0] > 1 || parts[1] >= 8) ? 'ok' : 'off'}"><span class="dot"></span>${t('Мод {v}', { v: EMB.esc(version || '—') })}</span>
        <span class="hint">${t('Мод встраивается в сборку при запуске: для каждой версии Minecraft собирается свой jar из общих исходников.')}</span>
      </div>
      <div class="ov-targets">
        ${targets.map(x => `<span class="ov-target ${built.has(x.jar) ? 'built' : x.supported ? 'pending' : 'planned'}" title="${EMB.esc(x.note || '')}">
          <b>${EMB.esc(x.id)}</b><span>${EMB.esc(EMB.LOADER_LABEL[x.loader] || x.loader)}</span>
          <i>${built.has(x.jar) ? t('есть') : x.supported ? t('в сборке нет jar') : t('запланировано')}</i>
        </span>`).join('') || `<span class="hint">${t('Список версий недоступен')}</span>`}
      </div>
    </div>`;
  const gcOpts = [['g1', t('G1 (рекомендуется)')], ['zgc', t('ZGC (меньше пауз, Java 17+)')], ['parallel', t('Parallel (быстрее, но с паузами)')], ['serial', t('SerialGC (только для маленькой памяти)')], ['none', t('Стандартный JVM')]];
  const resOpts = [[854, 480], [1280, 720], [1600, 900], [1920, 1080], [2560, 1440]];
  const presetCards = ['standard', 'optimized', 'potato'].map(p => `
      <label class="preset ${p === 'potato' ? 'potato' : ''}">
        <input type="radio" name="preset" value="${p}" ${perf.preset === p ? 'checked' : ''}>
        <b>${EMB.esc(t(EMB.PERF_LABEL[p]))}</b>
        <span>${EMB.esc(t(EMB.PERF_DESC[p]))}</span>
      </label>`).join('');

  const u = EMB.state.update;
  const updateCard = `
    <div class="card span-2" id="update-card">
      <h3>${t('Обновления')} <small>${t('проверка релизов на GitHub')}</small></h3>
      <div class="hint" style="margin-bottom:10px">${t('Лаунчер проверяет релизы {repo}. Windows — тихая установка, Linux — замена AppImage, установка .deb или распаковка архива (зависит от того, как лаунчер установлен).', { repo: EMB.esc(EMB.state.info && EMB.state.info.releaseRepo || 'blddv/Ember-Launcher') })}</div>
      ${u.asset ? `<div class="hint" style="margin-bottom:10px">${t('Файл: {name}')} ${EMB.esc(u.asset.name)}${u.plan ? ` · ${EMB.esc(t(u.plan.label))}` : ''}</div>` : ''}
      ${u.error ? `<div class="note warn">${EMB.esc(u.error)}</div>` : ''}
      <div class="row" style="align-items:center">
        <div class="grow">
          <b>${u.current || (EMB.state.info ? EMB.state.info.version : '')}</b>
          ${u.available ? `<span class="chip ok" style="margin-left:8px"><span class="dot"></span>${t('Доступна {v}', { v: EMB.esc(u.latest) })}</span>`
            : u.latest ? `<span class="chip" style="margin-left:8px"><span class="dot"></span>${t('Актуальная {v}', { v: EMB.esc(u.latest) })}</span>`
            : `<span class="hint" style="margin-left:8px">${t('проверка не выполнена')}</span>`}
        </div>
        ${u.checking ? `<span class="hint">${t('Проверяю…')}</span>`
          : u.downloading
            ? `<span class="hint">${t('Загрузка обновления…')}</span>`
            : `<button class="btn" data-act="update-check">${EMB.icon('refresh')} ${t('Проверить обновления')}</button>`}
      </div>
      ${u.downloading ? `<div class="progress" style="margin-top:14px"><div class="meta"><span>${t('Загрузка')}</span><b id="update-progress-value">${u.progress && u.progress.total ? Math.min(100, Math.round((u.progress.received / u.progress.total) * 100)) : ''}%</b></div><div class="bar"><i id="update-progress-bar" style="width:${u.progress && u.progress.total ? Math.min(100, Math.round((u.progress.received / u.progress.total) * 100)) : 30}%"></i></div></div>` : ''}
      ${u.available ? `<div class="row" style="margin-top:12px">
        ${u.downloaded
          ? `<button class="btn primary" data-act="update-install">${EMB.icon('check')} ${EMB.esc(t((u.plan && u.plan.label) || 'Открыть файл обновления'))}</button>
             <button class="btn" data-act="update-open">${EMB.icon('folder')} ${t('Показать файл (открыть папку с обновлением)')}</button>`
          : `<button class="btn primary" data-act="update-download" ${u.downloading ? 'disabled' : ''}>${EMB.icon('download')} ${t('Скачать {v}', { v: EMB.esc(u.latest) })}</button>`}
        ${u.url ? `<a href="#" data-act="update-release">${t('Открыть релиз на GitHub')}</a>` : ''}
      </div>` : ''}
      ${!u.available && u.latest ? `<div class="hint" style="margin-top:8px">${t('Загрузка и установка: лаунчер ставит обновление и перезапускается автоматически.')}</div>` : ''}
    </div>`;

  // Linux: выбор оконного бэкенда. Ozone-платформу Electron выбирает до
  // запуска JS, поэтому смена бэкенда сохраняется и перезапускает лаунчер.
  const info = EMB.state.info || {};
  const linuxCard = info.platform === 'linux' ? (() => {
    const pref = s.linuxBackend === 'wayland' || s.linuxBackend === 'x11' ? s.linuxBackend : 'auto';
    const avail = info.ozoneAvailable || { wayland: false, x11: true };
    const running = info.ozone === 'wayland' ? 'Wayland' : info.ozone === 'x11' ? 'X11' : '—';
    return `
      <div class="card" id="linux-card">
        <h3>${t('Окно на Linux')}</h3>
        <div class="field"><label>${t('Графический бэкенд')}</label>
          <select class="input" id="linux-backend">
            <option value="auto" ${pref === 'auto' ? 'selected' : ''}>${t('Автоматически (по сессии)')}</option>
            <option value="wayland" ${pref === 'wayland' ? 'selected' : ''} ${avail.wayland ? '' : 'disabled'}>${t('Wayland (нативный)')}</option>
            <option value="x11" ${pref === 'x11' ? 'selected' : ''} ${avail.x11 ? '' : 'disabled'}>${t('X11 / XWayland (совместимость)')}</option>
          </select>
          <div class="hint">${t('Сейчас: {mode}. Смена бэкенда перезапускает лаунчер.', { mode: running })}</div>
        </div>
      </div>`;
  })() : '';

  return `
    <h1 class="page-title">${t('Настройки')}</h1>
    <p class="page-sub">${t('Производительность, окно, источники модов, Orange Visuals и папка данных.')}</p>
    <div class="set-grid">
      <div class="card span-2">
        <h3>${t('Производительность')} <small>${t('пресеты для слабых ПК')}</small></h3>
        <div class="preset-grid">${presetCards}</div>
        <div class="switch" style="margin-top:14px">
          <div class="lbl"><b>${t('Ставить моды-оптимизаторы')}</b><span>${t('Sodium, Lithium, FerriteCore, EntityCulling и другие под загрузчик сборки. Моды, которых нет для её версии Minecraft, пропускаются. Ставятся один раз и скрываются из списка модов.')}</span></div>
          <label class="toggle"><input type="checkbox" id="perf-mods" ${perf.installMods ? 'checked' : ''}><span class="track"></span></label>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn" data-act="perf-apply">${EMB.icon('check')} ${t('Применить к выбранной сборке сейчас')}</button>
          <button class="btn" data-act="perf-install">${EMB.icon('download')} ${t('Поставить пакет модов в выбранную сборку')}</button>
        </div>
        <div class="hint" style="margin-top:10px">${t('Пресет применяется при каждом запуске: видеонастройки в options.txt и JVM-флаги. Объём памяти задаёт ползунок выше. Кнопки работают с выбранной сборкой и выбранным пресетом (сохранять настройки не нужно).')}</div>
      </div>
      <div class="card">
        <h3>${t('Память и Java')}</h3>
        <div class="field"><label>${t('Память для Minecraft')}</label>
          <div class="range-row"><input type="range" id="ram" min="2048" max="16384" step="512" value="${s.ram}"><b id="ram-val">${t('{v} ГБ', { v: (s.ram / 1024).toFixed(1) })}</b></div>
        </div>
        <div class="field"><label>${t('Сборщик мусора')}</label>
          <select class="input" id="gc">${gcOpts.map(([v, l]) => `<option value="${v}" ${s.gcPreset === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="field"><label>${t('Дополнительные аргументы JVM')}</label>
          <input class="input" id="jvm" placeholder="-Dfoo=bar" value="${EMB.esc(s.jvmArgs)}"></div>
        <div class="field"><label>${t('Путь к Java (необязательно)')}</label>
          <div class="row" style="flex-wrap:nowrap">
            <input class="input grow" id="javapath" placeholder="${t('Пусто — лаунчер сам скачает нужную Java')}" value="${EMB.esc(s.javaPath)}">
            <button class="btn" data-act="pick-java">${t('Выбрать…')}</button>
          </div>
          <div class="hint">${t('Java 21 или 25 (нужная версия выбирается автоматически), 17 или 8 для старых версий. Можно указать свою.')}</div>
        </div>
      </div>
      <div class="card">
        <h3>${t('Окно игры и лаунчер')}</h3>
        <div class="field"><label>${t('Разрешение окна')}</label>
          <select class="input" id="res">${resOpts.map(([w, h]) => `<option value="${w}x${h}" ${s.width === w && s.height === h ? 'selected' : ''}>${w} × ${h}</option>`).join('')}</select>
        </div>
        ${sw('fullscreen', t('Полноэкранный режим'), t('Minecraft запускается на весь экран'), s.fullscreen)}
        ${sw('closeOnLaunch', t('Сворачивать лаунчер после запуска'), t('Окно лаунчера сворачивается, когда игра стартовала'), s.closeOnLaunch)}
        ${sw('animations', t('Анимации интерфейса'), t('Выключите, если лаунчер тормозит на слабом ПК'), s.animations)}
        <div class="switch">
          <div class="lbl"><b>${t('Вкладки лаунчера')}</b><span>${t('Сверху — как сейчас, слева — вертикальное меню')}</span></div>
          <div class="row" style="gap:6px">
            <button class="btn small ${EMB.navLayout() === 'top' ? 'primary' : ''}" data-act="nav-top">${t('Сверху')}</button>
            <button class="btn small ${EMB.navLayout() === 'left' ? 'primary' : ''}" data-act="nav-left">${t('Слева')}</button>
          </div>
        </div>
        <div class="field"><label>${t('Ник в Minecraft на Rust')}</label>
          <input class="input" id="rustname" placeholder="${t('Игрок')}" maxlength="16" value="${EMB.esc(s.rustPlayerName || '')}">
          <div class="hint">${t('Подставляется при запуске Horizon и Rustcraft. Пусто — ник придумает сам движок. На Java-сборки не влияет.')}</div>
        </div>
      </div>
      ${linuxCard}
      <div class="card">
        <h3>${t('Источники модов')}</h3>
        <div class="field"><label>${t('GitHub токен (необязательно)')}</label>
          <input class="input" id="ghtoken" type="password" placeholder="ghp_… (без него лимит 60 запросов в час)" value="${EMB.esc(s.githubToken || '')}">
          <div class="hint">${t('Нужен только если поиск на GitHub перестал работать из-за лимита.')}</div>
        </div>
        <div class="field"><label>${t('CurseForge API Key')}</label>
          <input class="input" id="cfkey" type="password" placeholder="${t('Вставьте ключ')}" value="${EMB.esc(s.curseforgeKey)}">
          <div class="hint">${t('Бесплатный ключ: ')}<a href="#" data-act="open-cf-keys">console.curseforge.com</a>. ${t('Modrinth, Hangar и Smithed работают без ключа.')}</div>
        </div>
        <div class="field"><label>${t('Язык интерфейса')}</label>
          <select class="input" id="lang">
            ${EMB.i18n.list.map(l => `<option value="${l}" ${EMB.i18n.lang === l ? 'selected' : ''}>${EMB.esc(EMB.i18n.names[l] || l)}</option>`).join('')}
          </select>
          <div class="hint">${t('Выбор языка интерфейса лаунчера. Изменения применяются сразу.')}</div>
        </div>
      </div>
      ${updateCard}
      <div class="card span-2">
        <h3>${t('Orange Visuals')} <small>${t('собственный мод EMBER · темы, HUD, карта, музыка')}</small></h3>
        ${ovStatus}
${EMB.ovSettingsHtml(ov, { version, usageOn })}
      </div>
      <div class="card span-2">
        <h3>${t('Папка данных')} <small>${t('сборки, моды, миры, Java и библиотеки')}</small></h3>
        <div class="hint" style="margin-bottom:10px">${EMB.state.info && EMB.state.info.isCustom ? t('Выбрана своя папка.') : t('Стандартная папка лаунчера.')} ${t('Изменение перенесёт данные и перезапустит лаунчер.')}</div>
        <div class="row">
          <div class="grow hint mono" style="word-break:break-all">${EMB.esc(EMB.state.info ? EMB.state.info.base : '')}</div>
          <button class="btn" data-act="open-data">${EMB.icon('folder')} ${t('Открыть')}</button>
          <button class="btn" data-act="change-data">${t('Изменить папку…')}</button>
          ${EMB.state.info && EMB.state.info.isCustom ? `<button class="btn" data-act="reset-data">${t('По умолчанию')}</button>` : ''}
        </div>
      </div>
      <div class="card span-2">
        <div class="row" style="justify-content:flex-end">
          <button class="btn primary" data-act="save-settings">${EMB.icon('check')} ${t('Сохранить настройки')}</button>
        </div>
      </div>
    </div>`;
};

EMB.settingsView = EMB.settingsView || {};
EMB.settingsView.setOvKey = async function setOvKey(field, code) {
  EMB.state.keyCapture = null;
  EMB.state.settings.orangeVisuals[field] = code;
  try {
    await window.ember.settings.save({ orangeVisuals: { [field]: code } });
    EMB.toast(EMB.t('Клавиша назначена: {name}. Применится при следующем запуске игры', { name: EMB.glfwName(code) }), 'ok');
  } catch (e) {
    EMB.toast(e.message, 'err');
  }
  EMB.renderView();
};
})();
