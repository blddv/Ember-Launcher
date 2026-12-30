package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.SliderWidget;
import net.minecraft.client.util.InputUtil;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.DoubleConsumer;
import java.util.function.Function;
import java.util.function.Supplier;

/**
 * Меню Orange Visuals: открывается коротким нажатием клавиши меню (по умолчанию R SHIFT).
 *
 * Устроено как лаунчер: слева вкладки (HUD, Визуал, Карта, Музыка), справа настройки
 * выбранной вкладки, внизу — только нужные кнопки. Все изменения применяются сразу.
 */
public class OrangeScreen extends Screen {
    private static final int COL_W = 196;
    private static final int TAB_W = 132;
    private static final int GAP = 16;
    private static final int ROW = 23;
    private static final int BTN_H = 20;
    private static final int HEADER_H = 52;
    private static final int FOOTER_H = 40;
    private static final int TEXT = 0xFFF2F2F2;
    private static final String[] CORNERS = {"слева сверху", "справа сверху", "слева снизу", "справа снизу"};
    private static final String[] REPEAT_IDS = {"off", "all", "one"};
    private static final String[] REPEAT_NAMES = {"нет", "все", "один"};
    private static final String[] TABS = {"HUD", "Бой", "Визуал", "Карта", "Музыка"};
    private static final String[] CROSSHAIRS = {"крестик", "точка", "круг"};

    private final Config c = OrangeVisualsClient.CONFIG;
    private Theme theme;
    private int px;
    private int py;
    private int pw;
    private int ph;
    /** 0 — HUD, 1 — бой, 2 — визуал, 3 — карта, 4 — музыка */
    private int tab = 0;
    private long hudCountAt = 0L;
    private int hudLines = 0;

    public OrangeScreen() {
        this(null);
    }

    public OrangeScreen(Screen parent) {
        super(Text.literal("Orange Visuals"));
    }

    @Override
    protected void init() {
        theme = Theme.of(c);
        pw = TAB_W + GAP + COL_W * 2 + GAP * 2 + 40;
        ph = Math.min(height - 12, HEADER_H + 11 * ROW + 26 + FOOTER_H);
        px = width / 2 - pw / 2;
        py = Math.max(6, height / 2 - ph / 2);

        tabs();
        switch (tab) {
            case 1 -> combatTab();
            case 2 -> visualTab();
            case 3 -> mapTab();
            case 4 -> musicTab();
            default -> hudTab();
        }
        footer();
    }

    // ---------- вкладки слева ----------

    private void tabs() {
        int x = px + 16;
        int y = py + HEADER_H;
        for (int i = 0; i < TABS.length; i++) {
            final int idx = i;
            addDrawableChild(ButtonWidget.builder(Text.literal((i == tab ? "▍ " : "") + TABS[i]), b -> {
                tab = idx;
                clearAndInit();
            }).dimensions(x, y + i * 34, TAB_W, 28).build());
        }
        // Быстрые действия вынесены из вкладок: они одинаково нужны везде
        addDrawableChild(ButtonWidget.builder(Text.literal("Сброс темы"), b -> {
            c.theme = "ember";
            c.hudColorCustom = false;
            c.save();
            clearAndInit();
        }).dimensions(x, py + ph - FOOTER_H - 52, TAB_W, BTN_H).build());
        addDrawableChild(ButtonWidget.builder(Text.literal("Слабый ПК: " + onOffShort(c.lowEnd)), b -> {
            c.lowEnd = !c.lowEnd;
            c.save();
            b.setMessage(Text.literal("Слабый ПК: " + onOffShort(c.lowEnd)));
        }).dimensions(x, py + ph - FOOTER_H - 30, TAB_W, BTN_H).build());
    }

    // ---------- вкладка HUD ----------

    private void hudTab() {
        int x1 = areaX();
        int x2 = x1 + COL_W + GAP;
        int top = py + HEADER_H;
        int r = 0;

        button(x1, top + ROW * r++, COL_W, () -> Text.literal("Тема: " + Theme.name(c)), () -> {
            int idx = 0;
            for (int i = 0; i < Theme.IDs.length; i++) if (Theme.IDs[i].equals(c.theme)) idx = i;
            c.theme = Theme.IDs[(idx + 1) % Theme.IDs.length];
            theme = Theme.of(c);
            c.save();
        });
        button(x1, top + ROW * r++, COL_W,
                () -> Text.literal("Акцент: " + (c.hudColorCustom ? hex(c.hudColor) : "из темы")),
                () -> {
                    // Цикл по готовым акцентам: без ввода HEX в игре, но и без бесполезной кнопки
                    int[] palette = {0xFF7100, 0x4C8DFF, 0x35E0A1, 0xFF4D9A, 0xC77DFF, 0xFFD400};
                    c.hudColorCustom = true;
                    int idx = 0;
                    for (int i = 0; i < palette.length; i++) if (palette[i] == c.hudColor) idx = i;
                    c.hudColor = palette[(idx + 1) % palette.length];
                    theme = Theme.of(c);
                    c.save();
                });
        button(x1, top + ROW * r++, COL_W,
                () -> Text.literal("Раскладка: " + (c.hudLayout == 0 ? "панель" : "чипы")),
                () -> { c.hudLayout = (c.hudLayout + 1) % 2; c.save(); });
        slider(x1, top + ROW * r++, "Масштаб HUD", 0.6, 1.6, c.hudScale, v -> c.hudScale = v, v -> String.format("%.1f", v));
        slider(x1, top + ROW * r++, "Фон панели", 0.2, 0.95, c.hudBackground, v -> c.hudBackground = v, this::pct);
        button(x1, top + ROW * r++, COL_W, () -> Text.literal("Угол: " + CORNERS[c.hudCorner]),
                () -> c.hudCorner = (c.hudCorner + 1) % CORNERS.length);
        toggle(x1, top + ROW * r++, "Счётчик FPS", () -> c.hudFps, v -> c.hudFps = v);
        toggle(x1, top + ROW * r++, "Координаты", () -> c.hudCoords, v -> c.hudCoords = v);
        toggle(x1, top + ROW * r++, "Курс (компас)", () -> c.hudDirection, v -> c.hudDirection = v);
        toggle(x1, top + ROW * r++, "Часы", () -> c.hudClock, v -> c.hudClock = v);
        toggle(x1, top + ROW * r++, "Время в игре", () -> c.hudTime, v -> c.hudTime = v);

        r = 0;
        toggle(x2, top + ROW * r++, "Скорость", () -> c.hudSpeed, v -> c.hudSpeed = v);
        toggle(x2, top + ROW * r++, "Биом", () -> c.hudBiome, v -> c.hudBiome = v);
        toggle(x2, top + ROW * r++, "Блок под прицелом", () -> c.hudTarget, v -> c.hudTarget = v);
        toggle(x2, top + ROW * r++, "Прочность брони", () -> c.hudArmor, v -> c.hudArmor = v);
        toggle(x2, top + ROW * r++, "Время в мире", () -> c.hudSession, v -> c.hudSession = v);
        toggle(x2, top + ROW * r++, "Память (RAM)", () -> c.hudMemory, v -> c.hudMemory = v);
        toggle(x2, top + ROW * r++, "CPS (клики)", () -> c.hudCps, v -> c.hudCps = v);
        toggle(x2, top + ROW * r++, "Пинг", () -> c.hudPing, v -> c.hudPing = v);
        toggle(x2, top + ROW * r++, "Эффекты зелий", () -> c.hudPotions, v -> c.hudPotions = v);
        toggle(x2, top + ROW * r++, "Сейчас играет", () -> c.hudNowPlaying, v -> c.hudNowPlaying = v);
        toggle(x2, top + ROW * r++, "Водяной знак", () -> c.watermark, v -> c.watermark = v);
    }

    // ---------- вкладка боя ----------

    /**
     * Боевой HUD в духе Soup и Pulse: карточка цели, числа урона, клавиши,
     * броня, серия и вспомогательные подсказки. Всё выключено по умолчанию —
     * игрок сам решает, что ему нужно.
     */
    private void combatTab() {
        int x1 = areaX();
        int x2 = x1 + COL_W + GAP;
        int top = py + HEADER_H;
        int r = 0;

        toggle(x1, top + ROW * r++, "Карточка цели", () -> c.targetHud, v -> c.targetHud = v);
        toggle(x1, top + ROW * r++, "Числа урона", () -> c.damageNumbers, v -> c.damageNumbers = v);
        toggle(x1, top + ROW * r++, "Входящий урон", () -> c.damageSelf, v -> c.damageSelf = v);
        toggle(x1, top + ROW * r++, "Серия и дистанция", () -> c.combo, v -> c.combo = v);
        toggle(x1, top + ROW * r++, "Клавиши WASD", () -> c.keystrokes, v -> c.keystrokes = v);
        toggle(x1, top + ROW * r++, "CPS в клавишах", () -> c.keystrokesCps, v -> c.keystrokesCps = v);
        toggle(x1, top + ROW * r++, "Броня и предмет", () -> c.armorHud, v -> c.armorHud = v);
        toggle(x1, top + ROW * r++, "Тотемы", () -> c.totems, v -> c.totems = v);
        toggle(x1, top + ROW * r++, "Прогресс блока", () -> c.breakProgress, v -> c.breakProgress = v);

        r = 0;
        toggle(x2, top + ROW * r++, "Кольцо дальности", () -> c.hitRange, v -> c.hitRange = v);
        toggle(x2, top + ROW * r++, "Траектория броска", () -> c.trajectory, v -> c.trajectory = v);
        toggle(x2, top + ROW * r++, "Рамка блока", () -> c.blockOutline, v -> c.blockOutline = v);
        toggle(x2, top + ROW * r++, "Отметка попадания", () -> c.hitMarker, v -> c.hitMarker = v);
        button(x2, top + ROW * r++, COL_W, () -> Text.literal("Прицел: " + CROSSHAIRS[c.crosshairMode]),
                () -> { c.crosshairMode = (c.crosshairMode + 1) % CROSSHAIRS.length; c.crosshairDot = true; c.save(); });
        button(x2, top + ROW * r++, COL_W,
                () -> Text.literal("Фон HUD: " + (c.hudFade == 0 ? "как задан" : "гаснет в покое")),
                () -> { c.hudFade = (c.hudFade + 1) % 2; c.save(); });
        addDrawableChild(ButtonWidget.builder(Text.literal("Цель: " + targetStatus()), b -> {})
                .dimensions(x2, top + ROW * r++, COL_W, BTN_H).build()).active = false;
    }

    private String targetStatus() {
        if (!Combat.hasTarget()) return "под прицелом никого";
        return Combat.targetName() + " · " + Math.round(Combat.targetHealth()) + " HP";
    }

    // ---------- вкладка визуала ----------

    private void visualTab() {
        int x1 = areaX();
        int x2 = x1 + COL_W + GAP;
        int top = py + HEADER_H;
        int r = 0;

        toggle(x1, top + ROW * r++, "Зум на " + keyName(c.zoomKey), () -> c.zoom, v -> c.zoom = v);
        slider(x1, top + ROW * r++, "Сила зума", 0.05, 1.0, c.zoomFactor, v -> c.zoomFactor = v,
                v -> "FOV x" + String.format("%.2f", v));
        toggle(x1, top + ROW * r++, "Свой FOV", () -> c.customFov, v -> c.customFov = v);
        slider(x1, top + ROW * r++, "FOV", 30, 150, c.fov, v -> c.fov = Math.round(v), v -> String.valueOf(Math.round(v)));
        toggle(x1, top + ROW * r++, "Тёплый фильтр", () -> c.warm, v -> c.warm = v);
        slider(x1, top + ROW * r++, "Сила фильтра", 0.0, 1.0, c.warmStrength, v -> c.warmStrength = v, this::pct);
        toggle(x1, top + ROW * r++, "Затемнение краёв", () -> c.vignette, v -> c.vignette = v);
        slider(x1, top + ROW * r++, "Сила затемнения", 0.0, 1.0, c.vignetteStrength, v -> c.vignetteStrength = v, this::pct);

        r = 0;
        toggle(x2, top + ROW * r++, "Свой прицел", () -> c.crosshairDot, v -> c.crosshairDot = v);
        toggle(x2, top + ROW * r++, "Прицел расходится", () -> c.crosshairDynamic, v -> c.crosshairDynamic = v);
        toggle(x2, top + ROW * r++, "Отметка попадания", () -> c.crosshairHit, v -> c.crosshairHit = v);
        toggle(x2, top + ROW * r++, "Меню по " + keyName(c.menuKey), () -> c.menuOnShift, v -> c.menuOnShift = v);
    }

    // ---------- вкладка карты ----------

    private void mapTab() {
        int x1 = areaX();
        int x2 = x1 + COL_W + GAP;
        int top = py + HEADER_H;
        int r = 0;

        toggle(x1, top + ROW * r++, "Миникарта", () -> c.minimap, v -> c.minimap = v);
        toggle(x1, top + ROW * r++, "Вращение по взгляду", () -> c.minimapRotate, v -> c.minimapRotate = v);
        toggle(x1, top + ROW * r++, "Круглая форма", () -> c.minimapRound, v -> c.minimapRound = v);
        toggle(x1, top + ROW * r++, "Подписи меток", () -> c.minimapWaypointLabels, v -> c.minimapWaypointLabels = v);
        toggle(x1, top + ROW * r++, "Метка N", () -> c.minimapNorthLock, v -> c.minimapNorthLock = v);
        toggle(x1, top + ROW * r++, "Координаты под картой", () -> c.minimapCoords, v -> c.minimapCoords = v);
        button(x1, top + ROW * r++, COL_W, () -> Text.literal("Угол: " + CORNERS[c.minimapCorner]),
                () -> c.minimapCorner = (c.minimapCorner + 1) % CORNERS.length);

        r = 0;
        slider(x2, top + ROW * r++, "Размер карты", 64, 256, c.minimapSize,
                v -> c.minimapSize = (int) (Math.round(v / 16.0) * 16), v -> String.valueOf((int) (Math.round(v / 16.0) * 16)));
        slider(x2, top + ROW * r++, "Масштаб карты", 0.5, 2.0, c.minimapScale,
                v -> c.minimapScale = Math.round(v * 10) / 10.0, v -> String.format("%.1f", v));
        slider(x2, top + ROW * r++, "Шаг [ и ]", 4, 64, c.minimapZoomStep,
                v -> c.minimapZoomStep = (int) Math.round(v), v -> String.valueOf((int) Math.round(v)));
        toggle(x2, top + ROW * r++, "Сетка чанков", () -> c.minimapChunkGrid, v -> c.minimapChunkGrid = v);
        toggle(x2, top + ROW * r++, "Метки игроков EMBER", () -> c.presenceEnabled, v -> c.presenceEnabled = v);
        // Отметка «есть EMBER» — это только значок у ника, а не подтверждение личности.
        String peers = Presence.peerCount() == 0
                ? "Рядом никого с EMBER"
                : "С EMBER рядом: " + Presence.peerCount();
        addDrawableChild(ButtonWidget.builder(Text.literal(peers), b -> {})
                .dimensions(x2, top + ROW * r++, COL_W, BTN_H).build()).active = false;
        addDrawableChild(ButtonWidget.builder(Text.literal("Адрес сервиса меток — в лаунчере"), b -> {})
                .dimensions(x2, top + ROW * r++, COL_W, BTN_H).build()).active = false;
    }

    // ---------- вкладка музыки ----------

    private void musicTab() {
        int x1 = areaX();
        int x2 = x1 + COL_W + GAP;
        int top = py + HEADER_H;
        int r = 0;

        toggle(x1, top + ROW * r++, "Музыка в игре", () -> c.music, v -> c.music = v);
        toggle(x1, top + ROW * r++, "Автостарт", () -> c.musicAutoplay, v -> c.musicAutoplay = v);
        toggle(x1, top + ROW * r++, "Перемешать", () -> c.musicShuffle, v -> {
            c.musicShuffle = v;
            MusicPlayer.setShuffle(v);
        });
        button(x1, top + ROW * r++, COL_W, () -> Text.literal("Повтор: " + repeatName()), () -> {
            int idx = 0;
            for (int i = 0; i < REPEAT_IDS.length; i++) if (REPEAT_IDS[i].equals(c.musicRepeat)) idx = i;
            c.musicRepeat = REPEAT_IDS[(idx + 1) % REPEAT_IDS.length];
            MusicPlayer.setRepeat(c.musicRepeat);
        });
        slider(x1, top + ROW * r++, "Громкость", 0.0, 1.0, c.musicVolume, v -> {
            c.musicVolume = v;
            MusicPlayer.setVolume(v);
        }, this::pct);

        // Управление плеером — одна строка из трёх кнопок
        r = 0;
        int bw = (COL_W - 8) / 3;
        button(x2, top + ROW * r, bw, () -> Text.literal("« Пред."), MusicPlayer::prev);
        button(x2 + bw + 4, top + ROW * r, bw, () -> Text.literal("Пуск/Пауза"), MusicPlayer::togglePause);
        button(x2 + (bw + 4) * 2, top + ROW * r, bw, () -> Text.literal("След. »"), MusicPlayer::next);
        r++;
        button(x2, top + ROW * r++, COL_W, () -> Text.literal("Пересканировать папку"),
                () -> MusicPlayer.rescan(c.musicFolder));
    }

    // ---------- шапка и подвал ----------

    private void footer() {
        addDrawableChild(ButtonWidget.builder(Text.literal("Готово"), b -> close())
                .dimensions(px + pw / 2 - 80, py + ph - 30, 160, BTN_H).build());
    }

    private int areaX() {
        return px + 16 + TAB_W + GAP - 8;
    }

    // ---------- виджеты ----------

    private void toggle(int x, int y, String label, BooleanSupplier get, Consumer<Boolean> set) {
        button(x, y, COL_W, () -> onOff(label, get.getAsBoolean()), () -> set.accept(!get.getAsBoolean()));
    }

    private void button(int x, int y, int w, Supplier<Text> label, Runnable action) {
        addDrawableChild(ButtonWidget.builder(label.get(), b -> {
            action.run();
            b.setMessage(label.get());
        }).dimensions(x, y, w, BTN_H).build());
    }

    private void slider(int x, int y, String label, double min, double max, double cur,
                        DoubleConsumer set, Function<Double, String> fmt) {
        addDrawableChild(new Slider(x, y, label, min, max, cur, set, fmt));
    }

    private static Text onOff(String label, boolean on) {
        return Text.literal(label + ": ").append(
                Text.literal(on ? "вкл" : "выкл").formatted(on ? Formatting.GOLD : Formatting.GRAY));
    }

    private static String onOffShort(boolean on) {
        return on ? "вкл" : "выкл";
    }

    private static String hex(int argb) {
        return String.format("#%06X", argb & 0xFFFFFF);
    }

    private String repeatName() {
        for (int i = 0; i < REPEAT_IDS.length; i++) {
            if (REPEAT_IDS[i].equals(c.musicRepeat)) return REPEAT_NAMES[i];
        }
        return REPEAT_NAMES[1];
    }

    /** Название клавиши по GLFW-коду, как его видит Minecraft (например, «Right Shift») */
    static String keyName(int code) {
        try {
//#if mc129
            // 1.21.9: вместо кода и скан-кода принимается KeyInput
            return InputUtil.fromKeyCode(new net.minecraft.client.input.KeyInput(code, 0, 0))
                    .getLocalizedText().getString();
//#else
            return InputUtil.fromKeyCode(code, 0).getLocalizedText().getString();
//#endif
        } catch (Exception e) {
            return "клавиша " + code;
        }
    }

    private String pct(double v) {
        return Math.round(v * 100) + "%";
    }

    private final class Slider extends SliderWidget {
        private final String label;
        private final double min;
        private final double max;
        private final DoubleConsumer set;
        private final Function<Double, String> fmt;

        Slider(int x, int y, String label, double min, double max, double cur,
               DoubleConsumer set, Function<Double, String> fmt) {
            super(x, y, COL_W, BTN_H, Text.empty(), (cur - min) / (max - min));
            this.label = label;
            this.min = min;
            this.max = max;
            this.set = set;
            this.fmt = fmt;
            updateMessage();
        }

        private double actual() {
            return min + this.value * (max - min);
        }

        @Override
        protected void updateMessage() {
            if (label == null || fmt == null) return;
            setMessage(Text.literal(label + ": " + fmt.apply(actual())));
        }

        @Override
        protected void applyValue() {
            if (set != null) set.accept(actual());
        }
    }

    // ---------- отрисовка ----------

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        GameDraw<DrawContext> d = GameDrawModernCompat.INSTANCE;
        theme = Theme.of(c);
        d.fill(ctx, 0, 0, width, height, 0x99000000);
        d.fill(ctx, px, py, px + pw, py + ph, theme.panel(0.96));
        d.fill(ctx, px, py, px + pw, py + 2, theme.accent);
        d.fill(ctx, px + 16 + TAB_W + GAP - 8, py + HEADER_H - 8,
                px + pw - 24, py + HEADER_H - 7, theme.accentSoft & 0x44FFFFFF);
        d.text(ctx, "ORANGE VISUALS", px + 16, py + 10, theme.accent);
        d.text(ctx, "Меню " + keyName(c.menuKey) + " — короткое нажатие · Esc — закрыть", px + 16, py + 24, theme.muted);
        d.text(ctx, TABS[tab], areaX(), py + 36, theme.text);

        super.render(ctx, mouseX, mouseY, delta);

        // Строка состояния выбранной вкладки: то, что нельзя показать ползунком
        int y = py + ph - FOOTER_H - 8;
        String status = switch (tab) {
            case 1 -> "цель: " + targetStatus() + " · чисел урона " + DamageNumbers.active().size();
            case 2 -> "FOV " + Math.round(c.fov) + " · зум x" + String.format("%.2f", c.zoomFactor)
                    + (c.crosshairDot ? " · свой прицел" : "");
            case 3 -> "карта " + Minimap.displaySize(c) + "px · меток " + waypointCount();
            case 4 -> musicStatus();
            default -> "строк HUD: " + hudCount();
        };
        d.text(ctx, d.trim(status, pw - 210), px + 16, y, theme.muted);
    }

    private String musicStatus() {
        String now = MusicPlayer.currentName();
        String state = MusicPlayer.trackCount() == 0 ? "треков нет"
                : (MusicPlayer.isPlaying() ? (MusicPlayer.isPaused() ? "пауза" : "играет") : "остановлено");
        return "треков " + MusicPlayer.trackCount() + " · " + state + (now == null ? "" : " · " + now);
    }

    private long waypointCount() {
        MinecraftClient mc = MinecraftClient.getInstance();
        return mc.world == null ? 0 : Waypoints.countIn(Waypoints.dimOf(mc.world));
    }

    /** Строки HUD пересчитываются не каждый кадр, а раз в полсекунды. */
    private int hudCount() {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null) return 0;
        long now = System.currentTimeMillis();
        if (now - hudCountAt > 500) {
            hudCountAt = now;
            hudLines = HudItems.collect(mc, c).size();
        }
        return hudLines;
    }

    @Override
    public void renderBackground(DrawContext ctx, int mouseX, int mouseY, float delta) {
        // Затемнение рисуем в render(), здесь ничего: без размытия и двойного фона
    }

    @Override
    public boolean shouldPause() {
        return false;
    }

    @Override
    public void removed() {
        c.clamp();
        c.save();
        super.removed();
    }

    @Override
    public void close() {
        MinecraftClient.getInstance().setScreen(null);
    }
}
