(() => {
// Вкладка «Настройки»: производительность, окно, источники, обновления,
// Orange Visuals, папка данных и выбор языка интерфейса.
const EMB = (window.EMB = window.EMB || {});
const { t } = EMB;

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
  const sw = (id, label, desc, checked) => `
    <div class="switch">
      <div class="lbl"><b>${label}</b><span>${desc}</span></div>
      <label class="toggle"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><span class="track"></span></label>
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
             <button class="btn" data-act="update-open">${EMB.icon('folder')} ${t('Показать файл')}</button>`
          : `<button class="btn primary" data-act="update-download" ${u.downloading ? 'disabled' : ''}>${EMB.icon('download')} ${t('Скачать {v}', { v: EMB.esc(u.latest) })}</button>`}
        ${u.url ? `<a href="#" data-act="update-release">${t('Открыть релиз на GitHub')}</a>` : ''}
      </div>` : ''}
      ${!u.available && u.latest ? `<div class="hint" style="margin-top:8px">${t('Загрузка и установка: лаунчер ставит обновление и перезапускается автоматически.')}</div>` : ''}
    </div>`;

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
        <div class="field"><label>${t('Ник в Minecraft на Rust')}</label>
          <input class="input" id="rustname" placeholder="${t('Игрок')}" maxlength="16" value="${EMB.esc(s.rustPlayerName || '')}">
          <div class="hint">${t('Подставляется при запуске Horizon и Rustcraft. Пусто — ник придумает сам движок. На Java-сборки не влияет.')}</div>
        </div>
      </div>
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
        <div class="ov-grid">
          <div class="ov-col">
            <div class="ov-title">${t('Мод')}</div>
            ${sw('ov-enabled', t('Включить мод'), t('Ставится и обновляется при запуске сборки. Выключено — удаляется из сборок'), ov.enabled)}
            <div class="switch">
              <div class="lbl"><b>${t('Тема оформления')}</b><span>${t('HUD, карта, меню и прицел в одном стиле')}</span></div>
              <select class="input" id="ov-theme" style="width:150px">
                ${OV_THEMES.map(([v, l]) => `<option value="${v}" ${ov.theme === v ? 'selected' : ''}>${EMB.esc(t(l))}</option>`).join('')}
              </select>
            </div>
            <div class="switch">
              <div class="lbl"><b>${t('Раскладка HUD')}</b><span>${t('Панель строк или компактные чипы')}</span></div>
              <select class="input" id="ov-layout" style="width:150px">
                <option value="0" ${ov.hudLayout === 0 ? 'selected' : ''}>${t('Панель')}</option>
                <option value="1" ${ov.hudLayout === 1 ? 'selected' : ''}>${t('Чипы')}</option>
              </select>
            </div>
            <div class="slider-field"><label>${t('Фон панелей')}</label>
              <input type="range" id="ov-bg" min="20" max="95" step="5" value="${Math.round((ov.hudBackground || 0.72) * 100)}">
              <b id="ov-bg-val">${Math.round((ov.hudBackground || 0.72) * 100)}%</b>
            </div>

            <div class="ov-title" style="margin-top:16px">${t('HUD')}</div>
            <div class="ov-toggles">
              ${ovToggle('ov-fps', t('FPS'), ov.hudFps)}
              ${ovToggle('ov-coords', t('Координаты'), ov.hudCoords)}
              ${ovToggle('ov-dir', t('Курс'), ov.hudDirection)}
              ${ovToggle('ov-clock', t('Часы'), ov.hudClock)}
              ${ovToggle('ov-time', t('Время в игре'), ov.hudTime)}
              ${ovToggle('ov-speed', t('Скорость'), ov.hudSpeed)}
              ${ovToggle('ov-biome', t('Биом'), ov.hudBiome)}
              ${ovToggle('ov-target', t('Под прицелом'), ov.hudTarget)}
              ${ovToggle('ov-armor', t('Броня'), ov.hudArmor)}
              ${ovToggle('ov-session', t('Время в мире'), ov.hudSession)}
              ${ovToggle('ov-ram', t('RAM'), ov.hudMemory)}
              ${ovToggle('ov-cps', t('CPS'), ov.hudCps)}
              ${ovToggle('ov-ping', t('Пинг'), ov.hudPing)}
              ${ovToggle('ov-potions', t('Зелья'), ov.hudPotions)}
              ${ovToggle('ov-np', t('Сейчас играет'), ov.hudNowPlaying)}
              ${ovToggle('ov-toasts', t('Тосты треков'), ov.hudToasts)}
              ${ovToggle('ov-watermark', t('Водяной знак'), ov.watermark)}
            </div>

            <div class="ov-title" style="margin-top:16px">${t('Бой и PvP')}</div>
            <div class="hint" style="margin:-6px 0 8px">${t('Как в визуалах Soup и Pulse: карточка цели, числа урона, клавиши и дальность удара. Всё считается на клиенте и не даёт преимущества в игре.')}</div>
            <div class="ov-toggles">
              ${ovToggle('ov-targethud', t('Карточка цели'), ov.targetHud)}
              ${ovToggle('ov-damage', t('Числа урона'), ov.damageNumbers)}
              ${ovToggle('ov-damage-self', t('Входящий урон'), ov.damageSelf)}
              ${ovToggle('ov-combo', t('Серия и дистанция'), ov.combo)}
              ${ovToggle('ov-keystrokes', t('Клавиши WASD'), ov.keystrokes)}
              ${ovToggle('ov-keystrokes-cps', t('CPS в клавишах'), ov.keystrokesCps)}
              ${ovToggle('ov-armorhud', t('Броня и предмет'), ov.armorHud)}
              ${ovToggle('ov-totems', t('Тотемы'), ov.totems)}
              ${ovToggle('ov-break', t('Прогресс блока'), ov.breakProgress)}
              ${ovToggle('ov-hitrange', t('Кольцо дальности'), ov.hitRange)}
              ${ovToggle('ov-trajectory', t('Траектория броска'), ov.trajectory)}
              ${ovToggle('ov-blockoutline', t('Рамка блока'), ov.blockOutline)}
            </div>

            <div class="ov-title" style="margin-top:16px">${t('Вид HUD')}</div>
            <div class="row" style="gap:10px;flex-wrap:wrap">
              <select class="input" id="ov-crosshair-mode" style="max-width:190px">
                ${[['0', t('Прицел: крестик')], ['1', t('Прицел: точка')], ['2', t('Прицел: круг')]].map(([v, n]) => `<option value="${v}" ${String(ov.crosshairMode) === v ? 'selected' : ''}>${n}</option>`).join('')}
              </select>
              <select class="input" id="ov-hud-fade" style="max-width:190px">
                ${[['0', t('Фон HUD: как задан')], ['1', t('Фон HUD: гаснет в покое')]].map(([v, n]) => `<option value="${v}" ${String(ov.hudFade) === v ? 'selected' : ''}>${n}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="ov-col">
            <div class="ov-title">${t('Визуал и прицел')}</div>
            ${sw('ov-zoom', t('Плавный зум на {key}', { key: EMB.glfwName(ov.zoomKey) }), t('Удерживайте клавишу зума — картинка приближается'), ov.zoom)}
            <div class="slider-field"><label>${t('Сила зума')}</label>
              <input type="range" id="ov-zoom-factor" min="5" max="90" step="5" value="${Math.round(ov.zoomFactor * 100)}">
              <b id="ov-zoom-val">${Math.round(ov.zoomFactor * 100)}%</b>
            </div>
            <div class="hint" style="margin:-4px 0 10px">${t('Меньше — сильнее приближение.')}</div>
            ${ovToggle('ov-crosshair', t('Свой прицел'), ov.crosshairDot)}
            ${ovToggle('ov-crosshair-dyn', t('Прицел расходится'), ov.crosshairDynamic)}
            ${ovToggle('ov-crosshair-hit', t('Отметка попадания'), ov.crosshairHit)}

            <div class="ov-title" style="margin-top:16px">${t('Карта и метки')}</div>
            ${ovToggle('ov-minimap', t('Миникарта'), ov.minimap)}
            ${ovToggle('ov-north', t('Метка N'), ov.minimapNorthLock)}
            ${ovToggle('ov-wp-labels', t('Подписи меток'), ov.minimapWaypointLabels)}
            ${ovToggle('ov-mini-coords', t('Координаты под картой'), ov.minimapCoords)}
            ${ovToggle('ov-chunk-grid', t('Сетка чанков'), ov.minimapChunkGrid)}

            <div class="ov-title" style="margin-top:16px">${t('Музыка')}</div>
            ${ovToggle('ov-music', t('Музыка в игре'), ov.music)}
            <div class="field" style="margin-top:10px"><label>${t('Папка с музыкой')}</label>
              <div class="row" style="flex-wrap:nowrap">
                <input id="music-folder" class="input grow mono" value="${EMB.esc(ov.musicFolder || EMB.state.musicFolder || '')}" readonly>
                <button class="btn" data-act="pick-music">${t('Выбрать…')}</button>
              </div>
              <div class="hint">${t('mp3, ogg, wav. Вложенные папки тоже читаются (до трёх уровней).')}</div>
            </div>
          </div>

          <div class="ov-col">
            <div class="ov-title">${t('Клавиши')}</div>
            <div class="ov-keys">
              <button class="btn small" id="ov-menukey" data-code="${ov.menuKey}" data-act="ov-key" data-field="menuKey">${t('Меню: {name}', { name: EMB.esc(EMB.state.keyCapture === 'menuKey' ? t('нажмите клавишу…') : EMB.glfwName(ov.menuKey)) })}</button>
              <button class="btn small" id="ov-zoomkey" data-code="${ov.zoomKey}" data-act="ov-key" data-field="zoomKey">${t('Зум: {name}', { name: EMB.esc(EMB.state.keyCapture === 'zoomKey' ? t('нажмите клавишу…') : EMB.glfwName(ov.zoomKey)) })}</button>
              <button class="btn small" id="ov-mapkey" data-code="${ov.mapKey}" data-act="ov-key" data-field="mapKey">${t('Карта: {name}', { name: EMB.esc(EMB.state.keyCapture === 'mapKey' ? t('нажмите клавишу…') : EMB.glfwName(ov.mapKey)) })}</button>
              <button class="btn small" id="ov-waypointkey" data-code="${ov.waypointKey}" data-act="ov-key" data-field="waypointKey">${t('Метка: {name}', { name: EMB.esc(EMB.state.keyCapture === 'waypointKey' ? t('нажмите клавишу…') : EMB.glfwName(ov.waypointKey)) })}</button>
            </div>
            <div class="hint">${t('Нажмите кнопку, затем нужную клавишу. Esc — отмена. Короткое нажатие клавиши меню открывает меню в игре; карта и метка работают в мире.')}</div>

            <div class="ov-title" style="margin-top:16px">${t('Метки игроков EMBER')}</div>
            ${ovToggle('ov-presence', t('Включить метки'), ov.presenceEnabled)}
            <div class="field" style="margin-top:10px"><label>${t('HTTPS-адрес сервиса')}</label>
              <input class="input" id="ov-presence-url" placeholder="https://ember-launcher-site.vercel.app/api/presence" value="${EMB.esc(ov.presenceUrl || '')}" spellcheck="false">
              <div class="hint">${t('На Vercel нужен адрес вида https://проект.vercel.app/api/presence: релей — это функция, а не сайт.')}</div>
              <div class="hint">${t('Добровольно: отправляются UUID и хеш адреса сервера. Оба игрока указывают один сервис. Метка «[EMBER]» у ника значит только то, что у игрока тоже EMBER, — это не подтверждение личности. Изменения — со следующего запуска игры.')}</div>
            </div>
            <div class="hint" style="margin-top:8px">${t('Серверная часть — эта же папка репозитория: на Vercel корень проекта отдаёт функцию /api/presence, страниц у неё нет. Укажите полный адрес функции.')}</div>

            <div class="ov-title" style="margin-top:16px">${t('Статистика и обращения')}</div>
            ${ovToggle('ov-usage', t('Отправлять статистику'), usageOn)}
            <div class="hint">${t('Раз в две минуты уходит только случайный идентификатор установки и флаги «играю» и «Orange Visuals включён» — на сайт со счётчиками. Никаких аккаунтов, UUID и серверов. По умолчанию выключено.')}</div>
            <div class="row" style="margin-top:10px">
              <button class="btn" data-act="open-stats-site">${EMB.icon('ext')} ${t('Открыть сайт и написать об ошибке')}</button>
            </div>
            <div class="hint">${t('Там же форма обращений: ответ администратора появится в списке и исчезнет через двое суток после ответа.')}</div>
          </div>
        </div>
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
