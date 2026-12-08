package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * HUD Orange Visuals. Оформление берётся из темы (Theme), раскладка — из hudLayout:
 * 0 — классическая панель строк с акцентной полосой, 1 — компактные чипы в строку.
 *
 * Производительность: строки собираются раз в 150 мс (500 мс в режиме слабых ПК),
 * а не каждый кадр; ширина панели пересчитывается вместе с ними.
 */
public final class HudOverlay {
    private static final GameDraw<DrawContext> D = GameDrawModernCompat.INSTANCE;
    private static final int LINE = 10;
    private static final int CHIP_H = 13;
    private static final int CHIP_GAP = 4;

    /** Переиспользуемые списки строк: без новых ArrayList каждый кадр */
    private static final List<String> INFO_LINES = new ArrayList<>();
    private static final List<String> POTION_LINES = new ArrayList<>();

    // Кэш строк HUD: собираются не каждый кадр, а раз в период (чаще для обычного режима)
    private static long infoAt = 0L;
    private static int infoBoxW = 0;
    private static int infoBoxH = 0;

    // Кэш «Сейчас играет»
    private static String npTitle = null;
    private static int npMaxText = -1;
    private static String npShown = "";
    private static int npShownW = 0;
    private static String npTime = "0:00";
    private static long npTimeAt = 0L;

    private static int toastSerial = -1;
    private static long toastUntil = 0L;
    private static String toastText = "";

    private HudOverlay() {}

    public static void render(DrawContext ctx) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null || mc.options.hudHidden) return;
        Config cfg = OrangeVisualsClient.CONFIG;
        Theme theme = Theme.of(cfg);
        int w = mc.getWindow().getScaledWidth();
        int h = mc.getWindow().getScaledHeight();

        drawVisuals(ctx, cfg, theme, w, h);
        if (mc.currentScreen != null) return;

        drawInfoPanel(ctx, mc, cfg, theme, w, h);
        Minimap.render(ctx, mc, cfg, w, h);
        // Список зелий: справа сверху, ниже миникарты, если она там же
        int potY = (cfg.minimap && cfg.minimapCorner == 1) ? 6 + Minimap.totalHeight(cfg) + 4 : 6;
        if (cfg.hudPotions) drawPotions(ctx, mc, theme, w, potY);
        if (cfg.hudNowPlaying) drawNowPlaying(ctx, mc, theme, w);
        if (cfg.hudToasts) drawToast(ctx, mc, theme, w);
        if (cfg.watermark) {
            D.text(ctx, "EMBER · Orange Visuals", 4, h - 11, theme.accent);
        }
        // Боевые панели: карточка цели, клавиши, броня, тотемы, прогресс блока
        CombatHud.render(ctx, mc, cfg, theme, w, h);
        if (cfg.crosshairDot || cfg.hitMarker) Crosshair.render(ctx, cfg, theme, w, h);
    }

    // ---------- визуальные фильтры ----------

    private static void drawVisuals(DrawContext ctx, Config cfg, Theme theme, int w, int h) {
        if (cfg.warm) {
            int alpha = (int) (cfg.warmStrength * 0.22 * 255) & 0xFF;
            D.fill(ctx, 0, 0, w, h, (alpha << 24) | (theme.accent & 0xFFFFFF));
        }
        // Слабый ПК: виньетка (четыре градиента на весь кадр) не рисуется
        if (cfg.vignette && !cfg.lowEnd && cfg.vignetteStrength > 0.0) {
            int edge = Math.max(24, (int) (Math.min(w, h) * 0.28));
            int a = (int) (cfg.vignetteStrength * 200) & 0xFF;
            int dark = (a << 24) | 0x000000;
            int clear = 0x00000000;
            D.gradient(ctx, 0, 0, w, edge, dark, clear);
            D.gradient(ctx, 0, h - edge, w, h, clear, dark);
            D.gradient(ctx, 0, 0, edge, h, dark, clear);
            D.gradient(ctx, w - edge, 0, w, h, clear, dark);
        }
    }

    // ---------- информационная панель ----------

    private static void buildLines(MinecraftClient mc, Config cfg) {
        INFO_LINES.clear();
        for (Map.Entry<String, String> e : HudItems.collect(mc, cfg).entrySet()) {
            INFO_LINES.add(e.getValue());
        }
        int maxW = 0;
        for (String s : INFO_LINES) maxW = Math.max(maxW, D.width(s));
        if (cfg.hudLayout == 1) {
            // Компактные чипы: ширина — вся строка с отступами, высота — один ряд
            int sum = 0;
            for (String s : INFO_LINES) sum += D.width(s) + CHIP_GAP * 2;
            infoBoxW = Math.max(0, sum);
            infoBoxH = CHIP_H;
        } else {
            infoBoxW = maxW + 6 * 2 + 4;
            infoBoxH = INFO_LINES.size() * LINE + 6 * 2 - 2;
        }
    }

    private static void drawInfoPanel(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme, int w, int h) {
        long now = System.currentTimeMillis();
        // Строки собираются раз в период: 150 мс обычно, 500 мс в режиме для слабых ПК
        if (now - infoAt >= (cfg.lowEnd ? 500 : 150)) {
            infoAt = now;
            buildLines(mc, cfg);
        }
        if (INFO_LINES.isEmpty()) return;

        int pad = 6;
        int boxW = infoBoxW;
        int boxH = infoBoxH;
        double s = cfg.hudScale;
        int margin = 6;
        int sw = (int) Math.ceil(boxW * s);
        int sh = (int) Math.ceil(boxH * s);
        int x = (cfg.hudCorner == 0 || cfg.hudCorner == 2) ? margin : (int) (w / s) - margin - boxW;
        int y = (cfg.hudCorner == 0 || cfg.hudCorner == 1) ? margin : (int) (h / s) - margin - boxH;
        if (sw < 0 || sh < 0) return;

        int panel = theme.panel(cfg.hudBackground);
        D.push(ctx);
        D.scale(ctx, (float) s);
        if (cfg.hudLayout == 1) {
            int cx = x;
            for (String line : INFO_LINES) {
                int cw = D.width(line) + CHIP_GAP * 2;
                D.fill(ctx, cx, y, cx + cw, y + boxH, panel);
                D.fill(ctx, cx, y, cx + cw, y + 1, theme.accent);
                D.text(ctx, line, cx + CHIP_GAP, y + 3, theme.text);
                cx += cw + CHIP_GAP;
            }
        } else {
            Panels.card(D, ctx, x, y, boxW, boxH, theme, cfg.hudBackground * Panels.fade(cfg, true), true);
            D.fill(ctx, x, y, x + 2, y + boxH, theme.accent);
            // Тонкая верхняя кромка акцентом — «рамочный» вид вместо сплошной заливки
            D.fill(ctx, x, y, x + boxW, y + 1, theme.accentSoft & 0x66FFFFFF);
            int ty = y + pad;
            for (int i = 0; i < INFO_LINES.size(); i++) {
                int color = (i == 0 && cfg.hudFps) ? theme.accentSoft : theme.text;
                D.text(ctx, INFO_LINES.get(i), x + pad + 2, ty + i * LINE, color);
            }
        }
        D.pop(ctx);
    }

    // ---------- активные зелья ----------

    private static void drawPotions(DrawContext ctx, MinecraftClient mc, Theme theme, int w, int y) {
        POTION_LINES.clear();
        POTION_LINES.addAll(HudItems.potions(mc));
        if (POTION_LINES.isEmpty()) return;
        int maxW = 0;
        for (String s : POTION_LINES) maxW = Math.max(maxW, D.width(s));
        int pad = 6;
        int boxW = maxW + pad * 2 + 4;
        int boxH = POTION_LINES.size() * LINE + pad * 2 - 2;
        int x = w - boxW - 6;
        D.fill(ctx, x, y, x + boxW, y + boxH, theme.panel(0.8));
        D.fill(ctx, x + boxW - 2, y, x + boxW, y + boxH, theme.accent);
        for (int i = 0; i < POTION_LINES.size(); i++) {
            D.text(ctx, POTION_LINES.get(i), x + pad, y + pad + i * LINE, theme.text);
        }
    }

    // ---------- музыка ----------

    private static void drawNowPlaying(DrawContext ctx, MinecraftClient mc, Theme theme, int w) {
        String title = MusicPlayer.currentName();
        if (title == null || !MusicPlayer.isPlaying()) return;
        boolean paused = MusicPlayer.isPaused();
        String label = paused ? "ПАУЗА" : "СЕЙЧАС ИГРАЕТ";
        int maxText = Math.min(260, w - 160);
        // Обрезка названия пересчитывается только при смене трека или ширины
        if (!title.equals(npTitle) || maxText != npMaxText) {
            npTitle = title;
            npMaxText = maxText;
            npShown = D.trim(title, maxText);
            npShownW = D.width(npShown);
        }
        // Время обновляется четыре раза в секунду, а не каждый кадр
        long nowMs = System.currentTimeMillis();
        if (nowMs - npTimeAt >= 250) {
            npTimeAt = nowMs;
            npTime = HudItems.fmt(MusicPlayer.elapsedSeconds());
        }
        String shown = npShown;
        String time = npTime;

        int labelW = D.width(label);
        int textW = npShownW;
        int timeW = D.width(time);
        int eq = 18;
        int total = eq + 6 + labelW + 8 + textW + 8 + timeW;
        int x = (w - total) / 2;
        int y = 6;
        D.fill(ctx, x - 8, y - 3, x + total + 8, y + 11, theme.panel(0.8));
        D.fill(ctx, x - 8, y - 3, x + total + 8, y - 2, theme.accent);

        // Эквалайзер: высота полосок зависит от времени, при паузе застывает
        long t = System.currentTimeMillis();
        for (int i = 0; i < 3; i++) {
            double phase = paused ? 0.3 : (Math.sin(t / 140.0 + i * 1.7) + 1) / 2;
            int bh = 2 + (int) (phase * 7);
            int bx = x + i * 5;
            D.fill(ctx, bx, y + 9 - bh, bx + 3, y + 9, theme.accent);
        }
        int tx = x + eq + 6;
        D.text(ctx, label, tx, y, theme.accent);
        D.text(ctx, shown, tx + labelW + 8, y, theme.text);
        D.text(ctx, time, tx + labelW + 8 + textW + 8, y, theme.muted);
    }

    private static void drawToast(DrawContext ctx, MinecraftClient mc, Theme theme, int w) {
        int serial = MusicPlayer.changeSerial();
        if (serial != toastSerial) {
            toastSerial = serial;
            String name = MusicPlayer.currentName();
            if (name != null && MusicPlayer.isPlaying()) {
                toastText = "Сейчас: " + name;
                toastUntil = System.currentTimeMillis() + 3000;
            }
        }
        long left = toastUntil - System.currentTimeMillis();
        if (left <= 0 || toastText.isEmpty()) return;
        int alpha = (int) Math.min(255, left / 3000.0 * 255 * 2);
        int color = (alpha << 24) | (theme.text & 0xFFFFFF);
        String text = D.trim(toastText, Math.min(300, w - 40));
        int tw = D.width(text);
        int x = (w - tw) / 2;
        D.fill(ctx, x - 6, 22, x + tw + 6, 34, theme.panel(0.55 * (left / 3000.0)));
        D.text(ctx, text, x, 24, color);
    }
}
