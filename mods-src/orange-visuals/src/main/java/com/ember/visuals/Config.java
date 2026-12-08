package com.ember.visuals;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.fabricmc.loader.api.FabricLoader;

import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Настройки мода. Файл config/orangevisuals.json.
 * Лаунчер создаёт его с значениями по умолчанию, дальше им управляет сам мод (меню по умолчанию на R SHIFT).
 */
public class Config {
    // Опциональный сервис присутствия: по умолчанию полностью выключен.
    // Это только метка «у игрока тоже EMBER», а не подтверждение личности.
    public boolean presenceEnabled = false;
    public String presenceUrl = "";

    // HUD
    public boolean hudFps = true;
    public boolean hudCoords = true;
    public boolean hudClock = false;
    public boolean hudMemory = false;
    public boolean hudDirection = true;
    public boolean hudCps = false;
    public boolean hudNowPlaying = true;
    public boolean hudToasts = true;
    public double hudScale = 1.0;      // 0.6 .. 1.6
    public int hudCorner = 0;          // 0 — слева сверху, 1 — справа сверху, 2 — слева снизу, 3 — справа снизу
    public boolean crosshairDot = false;
    public boolean menuOnShift = true; // короткое нажатие клавиши меню открывает меню
    public boolean hudPing = false;
    public boolean hudPotions = false;
    public boolean watermark = false;
    public boolean minimap = true;
    public int minimapSize = 128;      // сколько блоков видно: 64 .. 256
    public double minimapScale = 1.0;  // размер на экране: 0.5 .. 2.0
    public int minimapCorner = 1;      // 0 — слева сверху, 1 — справа сверху, 2 — слева снизу, 3 — справа снизу
    public boolean minimapRotate = false; // карта поворачивается по взгляду, север показывает метка N
    public boolean minimapRound = false;  // круглая форма вместо квадрата
    public int menuKey = 344;          // GLFW-код клавиши меню: 344 — R SHIFT (задаётся в лаунчере)
    public int zoomKey = 67;           // GLFW-код клавиши зума: 67 — C
    public int mapKey = 78;            // N — полная карта
    public int waypointKey = 66;       // B — метка в текущей позиции

    // Визуал
    public boolean zoom = true;
    public boolean customFov = false;  // свой FOV вместо настройки Minecraft
    public double fov = 90;            // 30 .. 150
    public double zoomFactor = 0.25;   // 0.05 .. 1.0 (меньше — сильнее зум)
    public boolean warm = false;       // тёплый оранжевый фильтр
    public double warmStrength = 0.3;  // 0 .. 1
    public boolean vignette = false;   // затемнение краёв
    public double vignetteStrength = 0.5;
    public boolean lowEnd = false;     // режим для слабых ПК: реже обновляются HUD и миникарта, без виньетки

    // Оформление (1.8.0): общее для HUD, миникарты и меню
    public String theme = "ember";     // ember | midnight | mint | mono
    // 1.8.0: файл, созданный лаунчером, несёт отметку схемы — по ней видно, что конфиг
    // уже содержит новые поля, и синхронизация не досыпает их при каждом запуске.
    public int schema = 4;
    public int hudLayout = 0;          // 0 — панель строк, 1 — компактные чипы
    public boolean hudTime = false;    // игровое время суток
    public boolean hudSpeed = false;   // скорость игрока
    public boolean hudBiome = false;   // биом рядом
    public boolean hudTarget = false;  // блок под прицелом
    public boolean hudArmor = false;   // прочность брони
    public boolean hudSession = false; // время в мире за сессию
    public int hudColor = 0xFF7100;    // акцентный цвет поверх темы
    public boolean hudColorCustom = false;
    public double hudBackground = 0.72; // непрозрачность панели 0.2..0.95

    // Миникарта (1.8.0)
    public boolean minimapWaypointLabels = false; // подписи меток на карте
    public boolean minimapNorthLock = true;       // метка N на рамке
    public boolean minimapCoords = true;          // координаты под картой
    public boolean minimapChunkGrid = false;      // сетка чанков на полной карте
    public int minimapZoomStep = 16;              // шаг [ и ]

    // Прицел (1.8.0)
    public boolean crosshairDynamic = false;      // расходится при движении и ударе
    public boolean crosshairHit = false;          // отметка попадания

    // Боевой HUD (1.9.0): то, за что визуалы вроде Soup/Pulse ценят в PvP
    public boolean targetHud = false;      // карточка цели: ник, здоровье, броня, дистанция
    public boolean damageNumbers = false;  // всплывающие числа урона
    public boolean damageSelf = false;     // показывать и входящий урон
    public boolean combo = false;          // серия попаданий и последняя дистанция
    public boolean keystrokes = false;     // WASD, пробел, присед и кнопки мыши
    public boolean keystrokesCps = true;   // CPS в клавишах мыши
    public boolean armorHud = false;       // броня и предмет в руке с прочностью
    public boolean totems = false;         // счётчик тотемов в инвентаре
    public boolean breakProgress = false;  // прогресс разрушения блока
    public boolean hitMarker = true;       // отметка попадания на прицеле
    public boolean hitRange = false;       // кольцо дальности удара вокруг себя
    public boolean trajectory = false;     // предсказание полёта стрел и жемчуга
    public boolean blockOutline = false;   // рамка блока под прицелом
    public int crosshairMode = 0;          // 0 — крестик, 1 — точка, 2 — круг
    public int hudFade = 0;                // 0 — заданный фон, 1 — фон гаснет, когда HUD спокоен
    public int fontShadow = 1;             // 0 — без тени, 1 — с тенью
    // Порядок панелей правого столбца (клавиши, броня, тотемы) снизу вверх.
    // Список через запятую задаётся в лаунчере; неизвестные имена пропускаются.
    public String panelOrder = "keys,armor,totems";

    // Музыка в игре
    public boolean music = true;
    public String musicFolder = "";    // папка задаётся в лаунчере; можно поменять в файле
    public double musicVolume = 0.6;   // 0 .. 1
    public boolean musicAutoplay = true;
    public boolean musicShuffle = false;
    public String musicRepeat = "all"; // off | all | one

    public static Config load() {
        Path path = path();
        Config cfg = new Config();
        try {
            if (Files.exists(path)) {
                Config read = new Gson().fromJson(Files.readString(path), Config.class);
                if (read != null) cfg = read;
            }
        } catch (Exception ignored) {
            // битый файл — значения по умолчанию
        }
        cfg.clamp();
        return cfg;
    }

    public void save() {
        try {
            Path path = path();
            Files.createDirectories(path.getParent());
            Files.writeString(path, new GsonBuilder().setPrettyPrinting().create().toJson(this));
        } catch (Exception ignored) {
            // нет доступа к папке — настройки останутся до конца сессии
        }
    }

    public void clamp() {
        zoomFactor = clamp(zoomFactor, 0.05, 1.0);
        fov = clamp(fov, 30.0, 150.0);
        minimapSize = Math.max(64, Math.min(256, minimapSize));
        minimapScale = clamp(minimapScale, 0.5, 2.0);
        minimapCorner = Math.max(0, Math.min(3, minimapCorner));
        if (menuKey <= 0) menuKey = 344;
        if (zoomKey <= 0) zoomKey = 67;
        if (mapKey <= 0) mapKey = 78;
        if (waypointKey <= 0) waypointKey = 66;
        hudScale = clamp(hudScale, 0.6, 1.6);
        hudCorner = Math.max(0, Math.min(3, hudCorner));
        warmStrength = clamp(warmStrength, 0.0, 1.0);
        vignetteStrength = clamp(vignetteStrength, 0.0, 1.0);
        musicVolume = clamp(musicVolume, 0.0, 1.0);
        if (musicRepeat == null || !(musicRepeat.equals("off") || musicRepeat.equals("all") || musicRepeat.equals("one"))) {
            musicRepeat = "all";
        }
        if (musicFolder == null) musicFolder = "";
        if (theme == null || !(theme.equals("ember") || theme.equals("midnight") || theme.equals("mint") || theme.equals("mono"))) {
            theme = "ember";
        }
        hudLayout = Math.max(0, Math.min(1, hudLayout));
        hudBackground = clamp(hudBackground, 0.2, 0.95);
        minimapZoomStep = Math.max(4, Math.min(64, minimapZoomStep));
        if (hudColorCustom) hudColor = 0xFF000000 | (hudColor & 0xFFFFFF);
        crosshairMode = Math.max(0, Math.min(2, crosshairMode));
        hudFade = Math.max(0, Math.min(1, hudFade));
        fontShadow = Math.max(0, Math.min(1, fontShadow));
        if (panelOrder == null) panelOrder = "keys,armor,totems";
        if (schema < 4) schema = 4;
    }

    public static double clamp(double v, double lo, double hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    private static Path path() {
        return FabricLoader.getInstance().getConfigDir().resolve("orangevisuals.json");
    }
}
