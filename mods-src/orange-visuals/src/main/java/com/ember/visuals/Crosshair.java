package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.util.hit.HitResult;

/**
 * Свой прицел: крестик, точка или круг, расходящиеся лучи при движении и
 * короткая отметка попадания. Когда прицел мода включён, ванильный крест
 * скрывается миксином InGameHudMixin.
 */
public final class Crosshair {
    private static boolean wasAttack = false;
    private static long hitAt = 0L;
    private static double spread = 0.0;

    private Crosshair() {}

    public static void tick(MinecraftClient mc) {
        if (mc.options == null) return;
        boolean attack = mc.options.attackKey.isPressed();
        if (attack && !wasAttack && mc.crosshairTarget != null
                && mc.crosshairTarget.getType() == HitResult.Type.ENTITY) {
            hitAt = System.currentTimeMillis();
        }
        wasAttack = attack;
        Config cfg = OrangeVisualsClient.CONFIG;
        double target = 0.0;
        if (cfg.crosshairDynamic && mc.player != null) {
            double v = Math.hypot(mc.player.getVelocity().x, mc.player.getVelocity().z);
            target = Math.min(4.0, v * 40.0);
            if (mc.player.isUsingItem()) target += 1.0;
        }
        spread += (target - spread) * 0.2;
    }

    /** Отметка попадания по сущности: вызывается из миксина урона. */
    public static void markHit() {
        hitAt = System.currentTimeMillis();
    }

    public static void render(DrawContext ctx, Config cfg, Theme theme, int w, int h) {
        GameDraw<DrawContext> d = GameDrawModernCompat.INSTANCE;
        int cx = w / 2;
        int cy = h / 2;
        int gap = 2 + (int) Math.round(spread);
        boolean active = cfg.crosshairDot;

        if (active) {
            switch (cfg.crosshairMode) {
                case 1 -> {
                    // Точка: только центр, лучи скрыты
                    d.fill(ctx, cx - 1, cy - 1, cx + 1, cy + 1, theme.accent);
                }
                case 2 -> {
                    // Круг: восемь коротких штрихов по окружности
                    int r = 4 + gap;
                    for (int i = 0; i < 8; i++) {
                        double a = Math.PI / 4 * i;
                        int px = cx + (int) Math.round(Math.cos(a) * r);
                        int py = cy + (int) Math.round(Math.sin(a) * r);
                        d.fill(ctx, px, py, px + 1, py + 1, theme.accentSoft);
                    }
                    d.fill(ctx, cx, cy - 1, cx + 1, cy + 1, theme.accent);
                }
                default -> {
                    // Крестик EMBER: точка и четыре луча с зазором
                    d.fill(ctx, cx - 1, cy - 1, cx + 1, cy + 1, theme.accent);
                    d.fill(ctx, cx - gap - 3, cy, cx - gap, cy + 1, theme.text);
                    d.fill(ctx, cx + gap + 1, cy, cx + gap + 4, cy + 1, theme.text);
                    d.fill(ctx, cx, cy - gap - 3, cx + 1, cy - gap, theme.text);
                    d.fill(ctx, cx, cy + gap + 1, cx + 1, cy + gap + 4, theme.text);
                }
            }
        }

        // Отметка попадания рисуется и при ванильном кресте: так видно, что удар прошёл
        if (cfg.crosshairHit && cfg.hitMarker) {
            long left = hitAt + 220L - System.currentTimeMillis();
            if (left > 0) {
                double k = left / 220.0;             // затухание: ближе к концу штрихи короче
                int r = 4 + (int) Math.round((1.0 - k) * 2);
                int color = Panels.alpha(theme.accentSoft, 0.5 + 0.5 * k);
                d.fill(ctx, cx - r, cy - r, cx - r + 2, cy - r + 2, color);
                d.fill(ctx, cx + r - 2, cy - r, cx + r, cy - r + 2, color);
                d.fill(ctx, cx - r, cy + r - 2, cx - r + 2, cy + r, color);
                d.fill(ctx, cx + r - 2, cy + r - 2, cx + r, cy + r, color);
            }
        }
    }
}
