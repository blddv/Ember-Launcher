package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.util.hit.HitResult;

/**
 * Свой прицел: точка, расходящиеся лучи при движении и короткая отметка попадания.
 * Когда прицел мода включён, ванильный крест скрывается миксином InGameHudMixin.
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
                && mc.crosshairTarget.getType() == HitResult.Type.BLOCK) {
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

    public static void render(DrawContext ctx, Config cfg, Theme theme, int w, int h) {
        GameDraw<DrawContext> d = GameDrawModernCompat.INSTANCE;
        int cx = w / 2;
        int cy = h / 2;
        int gap = 2 + (int) Math.round(spread);

        // Точка
        d.fill(ctx, cx - 1, cy - 1, cx + 1, cy + 1, theme.accent);
        // Лучи с зазором: при движении расходятся
        d.fill(ctx, cx - gap - 3, cy, cx - gap, cy + 1, theme.text);
        d.fill(ctx, cx + gap + 1, cy, cx + gap + 4, cy + 1, theme.text);
        d.fill(ctx, cx, cy - gap - 3, cx + 1, cy - gap, theme.text);
        d.fill(ctx, cx, cy + gap + 1, cx + 1, cy + gap + 4, theme.text);

        if (cfg.crosshairHit) {
            long left = hitAt + 180L - System.currentTimeMillis();
            if (left > 0) {
                int r = 4;
                // Четыре косые штриха «попадания»
                d.fill(ctx, cx - r, cy - r, cx - r + 2, cy - r + 2, theme.accentSoft);
                d.fill(ctx, cx + r - 2, cy - r, cx + r, cy - r + 2, theme.accentSoft);
                d.fill(ctx, cx - r, cy + r - 2, cx - r + 2, cy + r, theme.accentSoft);
                d.fill(ctx, cx + r - 2, cy + r - 2, cx + r, cy + r, theme.accentSoft);
            }
        }
    }
}
