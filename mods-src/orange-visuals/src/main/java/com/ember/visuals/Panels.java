package com.ember.visuals;

/**
 * Общие приёмы отрисовки HUD: закруглённые панели, полоски, «стеклянный» фон
 * и цветовая шкала здоровья. Раньше каждый элемент HUD рисовал свой
 * прямоугольник и свою рамку — теперь вид у всего мода один и тот же.
 *
 * Все методы работают через GameDraw, поэтому одинаково годятся для
 * DrawContext (1.21.x) и для старого стека (1.20.x).
 */
public final class Panels {

    private Panels() {}

    /** Панель со скруглением: заливка, тонкая рамка и акцентная кромка сверху. */
    public static <T> void card(GameDraw<T> d, T ctx, int x, int y, int w, int h, Theme theme,
                                double opacity, boolean accentEdge) {
        int fill = theme.panel(opacity);
        int edge = lighten(fill, 0.16);
        if (h > 1) {
            d.fill(ctx, x + 2, y, x + w - 2, y + h, fill);
            d.fill(ctx, x, y + 2, x + w, y + h - 2, fill);
            d.fill(ctx, x + 1, y + 1, x + w - 1, y + h - 1, fill);
            // Углы: по одному пикселю, чтобы край читался как мягкий
            d.fill(ctx, x + 1, y, x + w - 1, y + 1, edge);
        } else {
            d.fill(ctx, x, y, x + w, y + h, fill);
        }
        d.fill(ctx, x + 2, y, x + w - 2, y + 1, accentEdge ? theme.accent : edge);
    }

    /** Как card, но с фоном из двух цветов: посветлее сверху, темнее снизу. */
    public static <T> void cardShaded(GameDraw<T> d, T ctx, int x, int y, int w, int h, Theme theme,
                                      double opacity) {
        int top = theme.panel(Math.min(0.95, opacity + 0.06));
        int bottom = theme.panel(Math.max(0.2, opacity - 0.06));
        if (h > 2) d.gradient(ctx, x + 1, y + 1, x + w - 1, y + h - 1, top, bottom);
        card(d, ctx, x, y, w, h, theme, 0.0, false);
        d.fill(ctx, x + 2, y, x + w - 2, y + 1, theme.accent);
    }

    /**
     * Горизонтальная полоска прогресса с «капсулой»: фон, заливка и светлый
     * блик сверху. Возвращает ширину заливки — удобно писать поверх.
     */
    public static <T> int bar(GameDraw<T> d, T ctx, int x, int y, int w, int h,
                              double value, int track, int fill, int shine) {
        int v = (int) Math.round(Math.max(0.0, Math.min(1.0, value)) * w);
        d.fill(ctx, x, y, x + w, y + h, track);
        if (v > 0) {
            d.fill(ctx, x, y, x + v, y + h, fill);
            int top = Math.max(1, h / 3);
            d.fill(ctx, x, y, x + v, y + top, shine);
        }
        return v;
    }

    /** Цвет здоровья: зелёный при полном, красный при нуле. */
    public static int health(double ratio) {
        double r = Math.max(0.0, Math.min(1.0, ratio));
        int red = (int) (40 + 215 * (1.0 - r));
        int green = (int) (60 + 180 * r);
        return 0xFF000000 | (red << 16) | (green << 8) | 0x40;
    }

    /** Цвет брони: голубой при целой, оранжевый при разбитой. */
    public static int armor(double ratio) {
        double r = Math.max(0.0, Math.min(1.0, ratio));
        int red = (int) (255 - 60 * r);
        int green = (int) (140 + 80 * r);
        int blue = (int) (70 + 150 * r);
        return 0xFF000000 | (red << 16) | (green << 8) | blue;
    }

    /** Осветляет цвет к белому на t (0..1), сохраняя альфу. */
    public static int lighten(int argb, double t) {
        int a = (argb >>> 24) & 0xFF;
        int r = (argb >> 16) & 0xFF, g = (argb >> 8) & 0xFF, b = argb & 0xFF;
        r = (int) (r + (255 - r) * t);
        g = (int) (g + (255 - g) * t);
        b = (int) (b + (255 - b) * t);
        return (a << 24) | (r << 16) | (g << 8) | b;
    }

    /** То же, но с заданной альфой: удобно для затухания. */
    public static int alpha(int argb, double t) {
        int a = (int) Math.round(Math.max(0.0, Math.min(1.0, t)) * ((argb >>> 24) & 0xFF));
        return (a << 24) | (argb & 0xFFFFFF);
    }

    /**
     * Прозрачность HUD: если игрок включил «фон гаснет, когда HUD спокоен»,
     * панели становятся почти невидимыми, когда ничего не происходит.
     */
    public static double fade(Config cfg, boolean busy) {
        if (cfg.hudFade == 0) return 1.0;
        return busy ? 1.0 : 0.35;
    }
}
