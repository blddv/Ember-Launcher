package com.ember.visuals;

/**
 * Палитра оформления. Одна и та же для HUD, миникарты, полной карты и меню,
 * поэтому тема переключает вид всего мода сразу.
 */
public final class Theme {
    public static final String[] IDs = {"ember", "midnight", "mint", "mono"};
    public static final String[] NAMES = {"EMBER", "Полночь", "Мята", "Моно"};

    public final int accent;
    public final int accentSoft;
    public final int panel;
    public final int dark;
    public final int text;
    public final int muted;

    private Theme(int accent, int accentSoft, int panel, int dark, int text, int muted) {
        this.accent = accent;
        this.accentSoft = accentSoft;
        this.panel = panel;
        this.dark = dark;
        this.text = text;
        this.muted = muted;
    }

    public static Theme of(Config cfg) {
        Theme base = switch (cfg.theme == null ? "ember" : cfg.theme) {
            case "midnight" -> new Theme(0xFF4C8DFF, 0xFF9DBEFF, 0xF2050B1A, 0xFF020614, 0xFFF2F4FA, 0xFF8FA3C7);
            case "mint" -> new Theme(0xFF35E0A1, 0xFFA6F4D5, 0xF2041512, 0xFF02100C, 0xFFF0FAF6, 0xFF8AB5A4);
            case "mono" -> new Theme(0xFFE6E6E6, 0xFFBDBDBD, 0xF2090909, 0xFF000000, 0xFFFFFFFF, 0xFF9A9A9A);
            default -> new Theme(0xFFFF7100, 0xFFFFB27A, 0xF2050B1A, 0xFF050B1A, 0xFFF2F2F2, 0xFF8FA3C7);
        };
        if (cfg.hudColorCustom) {
            return new Theme(0xFF000000 | (cfg.hudColor & 0xFFFFFF),
                    blend(0xFF000000 | (cfg.hudColor & 0xFFFFFF), 0xFFFFFFFF, 0.45),
                    base.panel, base.dark, base.text, base.muted);
        }
        return base;
    }

    public static String name(Config cfg) {
        for (int i = 0; i < IDs.length; i++) if (IDs[i].equals(cfg.theme)) return NAMES[i];
        return NAMES[0];
    }

    /** Панель с заданной непрозрачностью (0..1), сохраняя цвет темы. */
    public int panel(double opacity) {
        int a = (int) Math.round(Math.max(0.0, Math.min(1.0, opacity)) * 255);
        return (a << 24) | (panel & 0xFFFFFF);
    }

    static int blend(int a, int b, double t) {
        int ar = (a >> 16) & 0xFF, ag = (a >> 8) & 0xFF, ab = a & 0xFF;
        int br = (b >> 16) & 0xFF, bg = (b >> 8) & 0xFF, bb = b & 0xFF;
        int r = (int) (ar + (br - ar) * t), g = (int) (ag + (bg - ag) * t), bl = (int) (ab + (bb - ab) * t);
        return 0xFF000000 | (r << 16) | (g << 8) | bl;
    }
}
