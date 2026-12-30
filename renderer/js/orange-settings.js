// Полная карта настроек Orange Visuals для экрана лаунчера.
//
// Один список — один источник правды: из него строится интерфейс (переключатели,
// ползунки, списки значений), из него же берутся значения по умолчанию, которые
// лаунчер пишет в config/orangevisuals.json. Добавили поле в мод — добавили строку
// здесь, и оно сразу появляется в настройках, без правок вёрстки.
//
//   key    — имя поля в конфиге мода (совпадает с полем Config.java)
//   label  — подпись в интерфейсе
//   hint   — пояснение под переключателем (необязательно)
//   type   — bool | int | double | enum
//   group  — группа карточек: core, hud, combat, visual, map, music, off
//   def    — значение по умолчанию (для bool — include/...)
//   min/max/step — для чисел; values — для enum: [[значение, подпись], ...]
//   rel    — поле, от которого зависит настройка: если выключено, строка гаснет
//   mods   — минимальная версия мода, с которой поле поддерживается (например, '1.9.0')
//
// Группа off: настройка только в меню игры и не трогается лаунчером (пароль,
// пути и прочее, что нельзя задать из лаунчера безопасно).
(() => {
  const EMB = (window.EMB = window.EMB || {});

  const GROUPS = [
    ['core', 'Мод и тема'],
    ['hud', 'HUD'],
    ['combat', 'Бой и PvP'],
    ['visual', 'Визуал и прицел'],
    ['map', 'Карта и метки'],
    ['music', 'Музыка'],
  ];

  // Тексты, которые уже переведены в locales: подписи берём из словаря через t().
  const S = (key, label, hint, rest) => ({ key, label, hint, ...rest });

  const BOOL = (key, label, group, def, extra) => S(key, label, '', { type: 'bool', group, def, ...extra });
  const NUM = (key, label, group, def, min, max, step, extra) => S(key, label, '', { type: 'number', group, def, min, max, step, ...extra });

  const SETTINGS = [
    // --- общее ---
    BOOL('enabled', 'Включить мод', 'core', true, { hint: 'Выключено — мод удаляется из сборок при запуске' }),
    S('theme', 'Тема оформления', 'HUD, карта, меню и прицел в одном стиле', {
      type: 'enum', group: 'core', def: 'ember',
      values: [['ember', 'EMBER'], ['midnight', 'Полночь'], ['mint', 'Мята'], ['mono', 'Моно']],
    }),
    BOOL('menuOnShift', 'Меню по короткому нажатию', 'core', true),
    NUM('hudScale', 'Масштаб HUD', 'hud', 1.0, 0.6, 1.6, 0.1),
    NUM('hudBackground', 'Фон панелей', 'hud', 0.72, 0.2, 0.95, 0.05),
    BOOL('hudFade', 'Фон гаснет в покое', 'hud', false, { hint: 'Панели почти прозрачны, пока ничего не происходит' }),
    S('hudLayout', 'Раскладка HUD', 'Панель строк или компактные чипы', {
      type: 'enum', group: 'hud', def: 0, values: [[0, 'Панель'], [1, 'Чипы']],
    }),
    NUM('hudCorner', 'Угол HUD', 'hud', 0, 0, 3, 1, {
      values: [[0, 'слева сверху'], [1, 'справа сверху'], [2, 'слева снизу'], [3, 'справа снизу']],
    }),
    BOOL('lowEnd', 'Режим для слабых ПК', 'hud', false),
    BOOL('watermark', 'Водяной знак', 'hud', false),
    BOOL('fontShadow', 'Тени шрифта', 'hud', true, { hint: 'Выключено — текст HUD без тени, тоньше и легче' }),

    // --- строки HUD ---
    BOOL('hudFps', 'FPS', 'hud', true),
    BOOL('hudCoords', 'Координаты', 'hud', true),
    BOOL('hudDirection', 'Курс', 'hud', true),
    BOOL('hudClock', 'Часы', 'hud', false),
    BOOL('hudTime', 'Время в игре', 'hud', false),
    BOOL('hudSpeed', 'Скорость', 'hud', false),
    BOOL('hudBiome', 'Биом', 'hud', false),
    BOOL('hudTarget', 'Блок под прицелом', 'hud', false),
    BOOL('hudArmor', 'Прочность брони', 'hud', false),
    BOOL('hudSession', 'Время в мире', 'hud', false),
    BOOL('hudMemory', 'RAM', 'hud', false),
    BOOL('hudCps', 'CPS в панели', 'hud', false),
    BOOL('hudPing', 'Пинг', 'hud', false),
    BOOL('hudPotions', 'Зелья', 'hud', false),
    BOOL('hudNowPlaying', 'Сейчас играет', 'hud', true),
    BOOL('hudToasts', 'Тосты треков', 'hud', true),

    // --- бой ---
    BOOL('targetHud', 'Карточка цели', 'combat', false, { hint: 'Ник, здоровье, броня и дистанция цели' }),
    BOOL('damageNumbers', 'Числа урона', 'combat', false, { rel: 'targetHud' }),
    BOOL('damageSelf', 'Входящий урон', 'combat', false, { rel: 'damageNumbers' }),
    BOOL('combo', 'Серия и дистанция', 'combat', false),
    BOOL('keystrokes', 'Клавиши WASD', 'combat', false),
    BOOL('keystrokesCps', 'CPS в клавишах', 'combat', true, { rel: 'keystrokes' }),
    BOOL('armorHud', 'Броня и предмет', 'combat', false),
    BOOL('totems', 'Тотемы', 'combat', false),
    BOOL('breakProgress', 'Прогресс блока', 'combat', false),
    BOOL('hitRange', 'Кольцо дальности', 'combat', false),
    BOOL('trajectory', 'Траектория броска', 'combat', false),
    BOOL('blockOutline', 'Рамка блока', 'combat', false),

    // --- визуал ---
    BOOL('zoom', 'Плавный зум', 'visual', true),
    NUM('zoomFactor', 'Сила зума', 'visual', 0.25, 0.05, 1.0, 0.05, { hint: 'Меньше — сильнее приближение' }),
    BOOL('customFov', 'Свой FOV', 'visual', false),
    NUM('fov', 'FOV', 'visual', 90, 30, 150, 1, { rel: 'customFov' }),
    BOOL('warm', 'Тёплый фильтр', 'visual', false),
    NUM('warmStrength', 'Сила фильтра', 'visual', 0.3, 0, 1, 0.05, { rel: 'warm' }),
    BOOL('vignette', 'Затемнение краёв', 'visual', false),
    NUM('vignetteStrength', 'Сила затемнения', 'visual', 0.5, 0, 1, 0.05, { rel: 'vignette' }),
    BOOL('crosshairDot', 'Свой прицел', 'visual', false),
    BOOL('crosshairDynamic', 'Прицел расходится', 'visual', false, { rel: 'crosshairDot' }),
    BOOL('crosshairHit', 'Отметка попадания', 'visual', false, { rel: 'crosshairDot' }),
    S('crosshairMode', 'Вид прицела', '', {
      type: 'enum', group: 'visual', def: 0, rel: 'crosshairDot',
      values: [[0, 'Крестик'], [1, 'Точка'], [2, 'Круг']],
    }),
    BOOL('hitMarker', 'Отметка попадания при ванильном прицеле', 'visual', true),
    BOOL('hudColorCustom', 'Свой цвет акцента', 'visual', false, { hint: 'Иначе цвет берётся из темы; оттенок задаётся в меню игры' }),

    // --- карта ---
    BOOL('minimap', 'Миникарта', 'map', true),
    NUM('minimapSize', 'Размер карты (блоков)', 'map', 128, 64, 256, 16),
    NUM('minimapScale', 'Масштаб карты', 'map', 1.0, 0.5, 2.0, 0.1),
    NUM('minimapCorner', 'Угол карты', 'map', 1, 0, 3, 1, {
      values: [[0, 'слева сверху'], [1, 'справа сверху'], [2, 'слева снизу'], [3, 'справа снизу']],
    }),
    BOOL('minimapRotate', 'Вращение по взгляду', 'map', false),
    BOOL('minimapRound', 'Круглая форма', 'map', false),
    BOOL('minimapWaypointLabels', 'Подписи меток', 'map', false),
    BOOL('minimapNorthLock', 'Метка N', 'map', true),
    BOOL('minimapCoords', 'Координаты под картой', 'map', true),
    BOOL('minimapChunkGrid', 'Сетка чанков', 'map', false),
    NUM('minimapZoomStep', 'Шаг [ и ]', 'map', 16, 4, 64, 4),

    // --- музыка ---
    BOOL('music', 'Музыка в игре', 'music', true),
    BOOL('musicAutoplay', 'Автостарт', 'music', true, { rel: 'music' }),
    BOOL('musicShuffle', 'Перемешать', 'music', false, { rel: 'music' }),
    S('musicRepeat', 'Повтор', '', {
      type: 'enum', group: 'music', def: 'all', rel: 'music',
      values: [['off', 'Нет'], ['all', 'Все'], ['one', 'Один']],
    }),
    NUM('musicVolume', 'Громкость', 'music', 0.6, 0, 1, 0.05),

    // --- присутствие EMBER: адрес и включатель живут в отдельном блоке карточки ---
    BOOL('presenceEnabled', 'Метки игроков EMBER', 'core', false,
      { hint: 'Добровольный знак «[EMBER]» у ника; отправляются UUID и хеш адреса сервера' }),
  ];

  // Клавиши — отдельно: в интерфейсе это кнопка «нажмите клавишу», а не ползунок.
  // Поля, которые рисуются отдельными элементами (кнопки клавиш, список панелей),
  // а не общим переключателем: генератор разметки пропускает их в группах.
  // presenceEnabled рисуется в отдельном блоке «Метки игроков EMBER».
  const CUSTOM_UI = new Set(['panelOrder', 'presenceEnabled']);

  const KEYS = [
    ['menuKey', 'Меню'],
    ['zoomKey', 'Зум'],
    ['mapKey', 'Карта'],
    ['waypointKey', 'Метка'],
  ];

  // Панели HUD, которые можно собрать в произвольном порядке: порядок задаётся
  // в интерфейсе, мод рисует панели сверху вниз. Значения — те же имена, что у
  // элементов в CombatHud и HudOverlay.
  const PANELS = [
    ['info', 'Панель строк'],
    ['target', 'Карточка цели'],
    ['combo', 'Серия'],
    ['keys', 'Клавиши'],
    ['armor', 'Броня'],
    ['totems', 'Тотемы'],
    ['break', 'Прогресс блока'],
    ['nowplaying', 'Сейчас играет'],
    ['potions', 'Зелья'],
  ];

  const DEFAULT_PANEL_ORDER = PANELS.map(p => p[0]);
  const DEFAULT_PANEL_CORNERS = Object.fromEntries(PANELS.map(p => [p[0], 'default']));

  // Читает все поля из формы по идентификаторам ov-<ключ>. Отсутствующий в
  // разметке элемент не ломает сохранение: значение остаётся прежним.
  function readValues(current) {
    const out = { ...(current || {}) };
    const el = id => document.getElementById(id);
    // Клавиши задаются кнопками «нажмите клавишу», а не ползунками
    for (const [key] of KEYS) {
      const btn = el('ov-key-' + key);
      if (btn && btn.dataset.code) out[key] = +btn.dataset.code;
    }
    for (const f of SETTINGS) {
      const input = el('ov-' + f.key);
      if (!input) continue;
      if (f.type === 'bool') out[f.key] = !!input.checked;
      else if (f.type === 'enum' && typeof f.def === 'string') out[f.key] = input.value;
      else {
        const unit = el('ov-' + f.key + '-unit');
        out[f.key] = +input.value / (unit ? +unit.value || 1 : 1);
      }
    }
    return out;
  }

  // Гаснет ли зависимое поле: при выключенном родителе его не видно и менять нечего.
  function relState(key, values) {
    const f = byKey(key);
    if (!f || !f.rel) return null;
    return !!values[f.rel];
  }

  function byKey(key) {
    return SETTINGS.find(s => s.key === key) || null;
  }

  // Значение по умолчанию: булево, число или enum — как в Config.java.
  function defaults() {
    const out = {};
    for (const s of SETTINGS) out[s.key] = s.def;
    return out;
  }

  // Настройки, которые реально существуют в этой версии мода: старые сборки не
  // знают новых полей, и показывать их бессмысленно.
  function forModVersion(version) {
    return SETTINGS.filter(s => !s.mods || cmpVersion(version, s.mods) >= 0);
  }

  function cmpVersion(a, b) {
    const pa = String(a || '0').split('.').map(x => parseInt(x, 10) || 0);
    const pb = String(b || '0').split('.').map(x => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  EMB.orange = {
    GROUPS, SETTINGS, KEYS, PANELS, CUSTOM_UI, DEFAULT_PANEL_ORDER, DEFAULT_PANEL_CORNERS,
    byKey, defaults, forModVersion, cmpVersion, readValues, relState,
  };
  // Псевдоним для тестов и старых вызовов.
  EMB.orangeSettings = SETTINGS;
})();
