package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.SliderWidget;
import net.minecraft.client.util.InputUtil;
import org.lwjgl.glfw.GLFW;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.DoubleConsumer;
import java.util.function.Function;
import java.util.function.Supplier;

/** Настройки миникарты, полноэкранной карты и меток. Открывается из меню Orange Visuals. */
public final class MapSettingsScreen extends Screen {
    private static final int W = 220;
    private static final int ROW = 24;
    private static final int BTN_H = 20;
    private static final GameDraw<DrawContext> D = GameDrawModernCompat.INSTANCE;
    private static final String[] CORNERS = {"слева сверху", "справа сверху", "слева снизу", "справа снизу"};

    private int mapKey = OrangeVisualsClient.CONFIG.mapKey;
    private int waypointKey = OrangeVisualsClient.CONFIG.waypointKey;
    private int listening = 0;

    private final Screen parent;
    private final Config c = OrangeVisualsClient.CONFIG;
    private int px;
    private int py;
    private int pw;
    private int ph;

    public MapSettingsScreen(Screen parent) {
        super(Text.literal("Карта и метки"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        pw = W + 60;
        ph = 392;
        px = width / 2 - pw / 2;
        py = Math.max(6, height / 2 - ph / 2);
        int x = width / 2 - W / 2;
        int top = py + 40;
        int r = 0;

        // Когда карта выключена, тонкие настройки не нужны: остаётся один переключатель
        if (c.minimap) {
        toggle(x, top + ROW * r++, "Миникарта", () -> c.minimap, v -> c.minimap = v);
        toggle(x, top + ROW * r++, "Вращение по взгляду", () -> c.minimapRotate, v -> c.minimapRotate = v);
        toggle(x, top + ROW * r++, "Круглая форма", () -> c.minimapRound, v -> c.minimapRound = v);
        slider(x, top + ROW * r++, "Размер карты", 64, 256, c.minimapSize,
                v -> c.minimapSize = (int) (Math.round(v / 16.0) * 16), v -> String.valueOf((int) (Math.round(v / 16.0) * 16)));
        slider(x, top + ROW * r++, "Масштаб карты", 0.5, 2.0, c.minimapScale,
                v -> c.minimapScale = Math.round(v * 10) / 10.0, v -> String.format("%.1f", v));
        button(x, top + ROW * r++, W, () -> Text.literal("Угол: " + CORNERS[c.minimapCorner]),
                () -> c.minimapCorner = (c.minimapCorner + 1) % CORNERS.length);

        toggle(x, top + ROW * r++, "Подписи меток", () -> c.minimapWaypointLabels, v -> c.minimapWaypointLabels = v);
        toggle(x, top + ROW * r++, "Метка N", () -> c.minimapNorthLock, v -> c.minimapNorthLock = v);
        toggle(x, top + ROW * r++, "Координаты под картой", () -> c.minimapCoords, v -> c.minimapCoords = v);
        toggle(x, top + ROW * r++, "Сетка чанков на полной карте", () -> c.minimapChunkGrid, v -> c.minimapChunkGrid = v);
        slider(x, top + ROW * r++, "Шаг изменения размера", 4, 64, c.minimapZoomStep,
                v -> c.minimapZoomStep = (int) Math.round(v), v -> String.valueOf((int) Math.round(v)));
        } else {
            toggle(x, top + ROW * r++, "Миникарта", () -> c.minimap, v -> c.minimap = v);
        }

        // Клавиши работают прямо в игре: подсказки — здесь, без лишних кнопок-дублей.
        // Перепривязка — по клику на строку с названием клавиши (как в лаунчере).
        addDrawableChild(ButtonWidget.builder(Text.literal("Полная карта: " + keyName(mapKey)), b -> {
            listening = listening == 1 ? 0 : 1;
            b.setMessage(Text.literal(listening == 1 ? "Полная карта: нажмите клавишу…" : "Полная карта: " + keyName(c.mapKey)));
        }).dimensions(x, top + ROW * r++, W, BTN_H).build());
        addDrawableChild(ButtonWidget.builder(Text.literal("Метка: " + keyName(waypointKey)), b -> {
            listening = listening == 2 ? 0 : 2;
            b.setMessage(Text.literal(listening == 2 ? "Метка: нажмите клавишу…" : "Метка: " + keyName(c.waypointKey)));
        }).dimensions(x, top + ROW * r++, W, BTN_H).build());

        addDrawableChild(ButtonWidget.builder(Text.literal("Назад"), b -> close())
                .dimensions(width / 2 - 80, py + ph - 30, 160, BTN_H).build());
    }

    // ---------- виджеты ----------

    private void toggle(int x, int y, String label, BooleanSupplier get, Consumer<Boolean> set) {
        button(x, y, W, () -> onOff(label, get.getAsBoolean()), () -> set.accept(!get.getAsBoolean()));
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

    private static Text onOff(String label, boolean on) {
        return Text.literal(label + ": ").append(
                Text.literal(on ? "вкл" : "выкл").formatted(on ? Formatting.GOLD : Formatting.GRAY));
    }

    private final class Slider extends SliderWidget {
        private final String label;
        private final double min;
        private final double max;
        private final DoubleConsumer set;
        private final Function<Double, String> fmt;

        Slider(int x, int y, String label, double min, double max, double cur,
               DoubleConsumer set, Function<Double, String> fmt) {
            super(x, y, W, BTN_H, Text.empty(), (cur - min) / (max - min));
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
        Theme theme = Theme.of(c);
        D.fill(ctx, 0, 0, width, height, 0x88000000);
        D.fill(ctx, px, py, px + pw, py + ph, theme.panel(0.95));
        D.fill(ctx, px, py, px + pw, py + 2, theme.accent);
        D.textCentered(ctx, "КАРТА И МЕТКИ", width / 2, py + 9, theme.accent);
        D.textCentered(ctx, "M — вкл/выкл · [ ] — размер · " + keyName(c.waypointKey) + " — метка · "
                + keyName(c.mapKey) + " — полная карта", width / 2, py + 21, theme.muted);

        MinecraftClient mc = MinecraftClient.getInstance();
        int n = mc.world == null ? 0 : Waypoints.countIn(Waypoints.dimOf(mc.world));
        D.textCentered(ctx, "Меток в этом мире: " + n, width / 2, py + ph - 44, theme.muted);

        super.render(ctx, mouseX, mouseY, delta);
    }

    @Override
    public void renderBackground(DrawContext ctx, int mouseX, int mouseY, float delta) {
        // Затемнение рисуем в render(), без размытия и двойного фона
    }

    @Override
//#if mc129
    public boolean keyPressed(net.minecraft.client.input.KeyInput input) {
        int keyCode = input.key();
//#else
    public boolean keyPressed(int keyCode, int scanCode, int modifiers) {
//#endif
        if (listening != 0) {
            if (keyCode != GLFW.GLFW_KEY_ESCAPE && keyCode != GLFW.GLFW_KEY_UNKNOWN) {
                if (listening == 1) {
                    c.mapKey = keyCode;
                    mapKey = keyCode;
                } else {
                    c.waypointKey = keyCode;
                    waypointKey = keyCode;
                }
                c.save();
            }
            listening = 0;
            clearAndInit();
            return true;
        }
//#if mc129
        return super.keyPressed(input);
//#else
        return super.keyPressed(keyCode, scanCode, modifiers);
//#endif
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
        MinecraftClient.getInstance().setScreen(parent);
    }
}
