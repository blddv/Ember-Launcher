package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.entity.EquipmentSlot;
import net.minecraft.item.ItemStack;
import net.minecraft.util.hit.BlockHitResult;

/**
 * Боевые панели HUD: карточка цели, серия попаданий, клавиши, броня,
 * тотемы и прогресс разрушения блока.
 *
 * У каждой панели своё место, а порядок в правом столбце задаётся настройкой
 * panelOrder («keys,armor,totems»): панели, которые рисуются в одном углу,
 * не наезжают друг на друга, а идут стопкой снизу вверх.
 */
public final class CombatHud {
    private static final GameDraw<DrawContext> D = GameDrawModernCompat.INSTANCE;

    private static final int CARD_W = 132;
    private static final int CARD_H = 40;
    private static final int KEY = 16;
    private static final int GAP = 4;

    // Кэш прогресса разрушения: пересчитывается между тиками, а не каждый кадр
    private static net.minecraft.util.math.BlockPos breakPos = null;
    private static float breakProgress = 0f;
    private static long breakStart = 0L;

    private CombatHud() {}

    public static void render(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme, int w, int h) {
        double fade = Panels.fade(cfg, busy(mc, cfg));
        if (cfg.targetHud) targetCard(ctx, mc, cfg, theme, w, fade);
        if (cfg.combo) combo(ctx, mc, cfg, theme, w, h, fade);
        // Панели правого столбца: снизу вверх, в порядке panelOrder
        int y = h - 6;
        for (String name : rightColumn(cfg)) {
            switch (name) {
                case "keys" -> { int ph = keysHeight(); y -= ph; keys(ctx, mc, cfg, theme, w, y, fade); }
                case "armor" -> {
                    int ph = armorHeight(mc);
                    if (ph > 0) { y -= ph; armor(ctx, mc, cfg, theme, w, y, fade); } else continue;
                }
                case "totems" -> {
                    if (Combat.totems(mc) == 0) continue;
                    y -= 14; totemBox(ctx, mc, cfg, theme, w, y, fade);
                }
                default -> { }
            }
            y -= GAP;
        }
        if (cfg.breakProgress) breakBar(ctx, mc, cfg, theme, w, h, fade);
    }

    /** Порядок панелей правого столбца из настройки: неизвестные имена отбрасываются. */
    static java.util.List<String> rightColumn(Config cfg) {
        java.util.List<String> out = new java.util.ArrayList<>();
        String raw = cfg.panelOrder == null ? "" : cfg.panelOrder;
        for (String part : raw.split(",")) {
            String name = part.trim().toLowerCase();
            if ((name.equals("keys") && cfg.keystrokes) || (name.equals("armor") && cfg.armorHud)
                    || (name.equals("totems") && cfg.totems)) {
                if (!out.contains(name)) out.add(name);
            }
        }
        // Панель включена, но потерялась в порядке — добавляем в конец
        if (cfg.keystrokes && !out.contains("keys")) out.add("keys");
        if (cfg.armorHud && !out.contains("armor")) out.add("armor");
        if (cfg.totems && !out.contains("totems")) out.add("totems");
        return out;
    }

    private static int keysHeight() { return (KEY + 2) * 4; }

    private static int armorHeight(MinecraftClient mc) {
        if (mc.player == null) return 0;
        EquipmentSlot[] slots = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};
        int rows = 0;
        for (EquipmentSlot slot : slots) if (!mc.player.getEquippedStack(slot).isEmpty()) rows++;
        if (!mc.player.getMainHandStack().isEmpty()) rows++;
        return rows == 0 ? 0 : rows * 13 + 6;
    }

    /** HUD «спокоен», пока нет цели, удара и разрушения блока — тогда фон гаснет. */
    private static boolean busy(MinecraftClient mc, Config cfg) {
        if (Combat.hasTarget() || Combat.recentHit()) return true;
        if (mc.player != null && (mc.player.isUsingItem() || mc.player.handSwinging)) return true;
        if (mc.options != null && mc.options.attackKey.isPressed() && mc.crosshairTarget != null
                && mc.crosshairTarget.getType() == net.minecraft.util.hit.HitResult.Type.BLOCK) return true;
        return mc.player != null && mc.player.isSneaking();
    }

    // ---------- карточка цели ----------

    private static void targetCard(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme, int w, double fade) {
        if (!Combat.hasTarget()) return;
        double s = Math.max(0.85, cfg.hudScale);
        int cardW = (int) (CARD_W * s);
        int x = w / 2 - cardW / 2;
        int y = 26;

        D.push(ctx);
        D.scale(ctx, (float) s);
        int cx = (int) (x / s);
        int cy = (int) (y / s);
        Panels.card(D, ctx, cx, cy, CARD_W, CARD_H, theme, 0.82 * fade, true);

        // Ник и вид цели
        String name = D.trim(Combat.targetName(), CARD_W - 34);
        D.text(ctx, name, cx + 6, cy + 5, theme.text);
        String kind = Combat.isPlayerTarget() ? "игрок" : "моб";
        D.text(ctx, kind, cx + CARD_W - 6 - D.width(kind), cy + 5, theme.muted);

        // Полоска здоровья: цвет от зелёного к красному
        int barW = CARD_W - 12;
        int barY = cy + 17;
        double ratio = Combat.targetHealthRatio();
        Panels.bar(D, ctx, cx + 6, barY, barW, 5, ratio,
                theme.panel(0.55), Panels.health(ratio), Panels.lighten(Panels.health(ratio), 0.35));

        // Цифры: HP, броня, дистанция
        String hp = String.format("%.1f", Combat.targetHealth()) + "/" + String.format("%.0f", Combat.targetMaxHealth());
        D.text(ctx, hp, cx + 6, cy + 25, 0xFFF2F2F2);
        String armor = Combat.targetArmor() > 0 ? "⛨ " + String.format("%.0f", Combat.targetArmor()) : "";
        if (!armor.isEmpty()) D.text(ctx, armor, cx + 6 + D.width(hp) + 8, cy + 25, defaultArmor());
        String dist = String.format("%.1f м", Combat.targetDistance());
        D.text(ctx, dist, cx + CARD_W - 6 - D.width(dist), cy + 25, theme.muted);

        // Вспышка при попадании: тонкая кромка по краю карточки
        if (Combat.recentHit()) {
            D.fill(ctx, cx, cy, cx + CARD_W, cy + 1, theme.accentSoft);
            D.fill(ctx, cx, cy + CARD_H - 1, cx + CARD_W, cy + CARD_H, theme.accentSoft);
        }
        D.pop(ctx);
    }

    // ---------- серия и дистанция удара ----------

    private static void combo(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme,
                              int w, int h, double fade) {
        int count = Combat.combo();
        if (count <= 0) return;
        String text = "x" + count;
        String reach = String.format("%.1f м", Combat.lastReach());
        int tw = D.width(text);
        int rw = D.width(reach);
        int boxW = Math.max(tw, rw) + 12;
        int x = w / 2 - boxW / 2;
        int y = h / 2 + 26;
        Panels.card(D, ctx, x, y, boxW, 26, theme, 0.78 * fade, true);
        D.textCentered(ctx, text, x + boxW / 2, y + 4, theme.accent);
        D.textCentered(ctx, reach, x + boxW / 2, y + 15, theme.muted);
    }

    // ---------- клавиши ----------

    private static void keys(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme,
                             int w, int y, double fade) {
        var o = mc.options;
        if (o == null) return;
        int row = KEY + 2;
        int baseX = w - 6 - KEY * 3 - 4;
        int baseY = y;

        key(ctx, baseX + row, baseY, "W", o.forwardKey.isPressed(), theme, fade);
        key(ctx, baseX, baseY + row, "A", o.leftKey.isPressed(), theme, fade);
        key(ctx, baseX + row, baseY + row, "S", o.backKey.isPressed(), theme, fade);
        key(ctx, baseX + row * 2, baseY + row, "D", o.rightKey.isPressed(), theme, fade);

        // Пробел, присед и кнопки мыши — ниже
        int y2 = baseY + row * 2 + 2;
        key(ctx, baseX, y2, "SNK", o.sneakKey.isPressed(), theme, fade);
        key(ctx, baseX + row, y2, "SPC", o.jumpKey.isPressed(), theme, fade);
        String lmb = cfg.keystrokesCps ? "L" + Clicks.lmb() : "LMB";
        String rmb = cfg.keystrokesCps ? "R" + Clicks.rmb() : "RMB";
        key(ctx, baseX + row * 2, y2, lmb, o.attackKey.isPressed(), theme, fade);
        key(ctx, baseX, y2 + row, rmb, o.useKey.isPressed(), theme, fade);
    }

    /** Одна «клавиша»: рамка, заливка при нажатии и подпись. */
    private static void key(DrawContext ctx, int x, int y, String label, boolean down, Theme theme, double fade) {
        int fill = down ? theme.accent : theme.panel(0.62 * fade);
        int border = down ? Panels.lighten(theme.accent, 0.4) : theme.panel(0.9 * fade);
        D.fill(ctx, x, y, x + KEY, y + KEY, border);
        D.fill(ctx, x + 1, y + 1, x + KEY - 1, y + KEY - 1, fill);
        int color = down ? 0xFF1A0D06 : theme.text;
        D.textCentered(ctx, D.trim(label, KEY - 2), x + KEY / 2, y + (KEY - 8) / 2, color);
    }

    // ---------- броня и предмет в руке ----------

    private static void armor(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme,
                              int w, int y, double fade) {
        if (mc.player == null) return;
        EquipmentSlot[] slots = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};
        String[] labels = {"ШЛЕМ", "БРОНЯ", "ШТАНЫ", "БОТЫ"};
        int rowH = 13;
        int boxW = 104;
        int rows = 0;
        for (EquipmentSlot slot : slots) if (!mc.player.getEquippedStack(slot).isEmpty()) rows++;
        ItemStack hand = mc.player.getMainHandStack();
        if (!hand.isEmpty()) rows++;
        if (rows == 0) return;
        int boxH = rows * rowH + 6;
        int x = w - boxW - 6;
        Panels.card(D, ctx, x, y, boxW, boxH, theme, 0.78 * fade, true);
        int row = 0;
        for (int i = 0; i < slots.length; i++) {
            ItemStack stack = mc.player.getEquippedStack(slots[i]);
            if (stack.isEmpty()) continue;
            durability(ctx, x, y, boxW, rowH, row, labels[i], stack, theme, fade);
            row++;
        }
        if (!hand.isEmpty()) durability(ctx, x, y, boxW, rowH, row, "В РУКЕ", hand, theme, fade);
    }

    private static void durability(DrawContext ctx, int x, int y, int boxW, int rowH, int row,
                                   String label, ItemStack stack, Theme theme, double fade) {
        int ty = y + 4 + row * rowH;
        D.text(ctx, label, x + 5, ty, theme.muted);
        if (stack.isDamageable()) {
            double left = 1.0 - (double) stack.getDamage() / Math.max(1, stack.getMaxDamage());
            int barX = x + 44;
            int barW = boxW - 48;
            Panels.bar(D, ctx, barX, ty + 2, barW, 4, left, theme.panel(0.6 * fade),
                    Panels.armor(left), Panels.lighten(Panels.armor(left), 0.4));
            String pct = Math.round(left * 100) + "%";
            D.text(ctx, pct, barX + barW - D.width(pct), ty - 3, theme.muted);
        } else {
            String name = D.trim(stack.getName().getString(), boxW - 48);
            D.text(ctx, name, x + 44, ty, theme.text);
        }
    }

    // ---------- тотемы ----------

    private static void totemBox(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme,
                                 int w, int y, double fade) {
        int count = Combat.totems(mc);
        if (count == 0) return;
        String text = "ТОТЕМ " + count;
        int boxW = D.width(text) + 12;
        int x = w - boxW - 6;
        Panels.card(D, ctx, x, y, boxW, 14, theme, 0.78 * fade, true);
        D.text(ctx, text, x + 6, y + 3, count <= 1 ? 0xFFFF9A6B : theme.text);
    }

    // ---------- разрушение блока ----------

    /**
     * Полоска прогресса камня под прицелом. Точное время копания зависит от
     * инструмента, блока и зачарований — его знает сервер, поэтому полоска
     * показывает прогресс по времени удержания кнопки, а не выдумывает доли.
     */
    private static void breakBar(DrawContext ctx, MinecraftClient mc, Config cfg, Theme theme,
                                 int w, int h, double fade) {
        if (mc.crosshairTarget == null
                || !(mc.crosshairTarget instanceof BlockHitResult hit)
                || mc.options == null || !mc.options.attackKey.isPressed() || mc.currentScreen != null) {
            breakProgress = 0f;
            breakPos = null;
            return;
        }
        var pos = hit.getBlockPos();
        long now = System.currentTimeMillis();
        if (!pos.equals(breakPos)) {
            breakPos = pos;
            breakStart = now;
            breakProgress = 0f;
        }
        // 1 секунда — ориентир темпа: полоска плавно заполняется и обнуляется
        breakProgress = Math.min(1f, (now - breakStart) / 1000f);
        int boxW = 96;
        int x = w / 2 - boxW / 2;
        // Если карточка цели и серия уже заняли место под прицелом — опускаемся ниже
        int y = h / 2 + (cfg.combo && Combat.combo() > 0 ? 40 : 16);
        Panels.card(D, ctx, x, y, boxW, 14, theme, 0.76 * fade, true);
        D.text(ctx, "БЛОК", x + 5, y + 3, theme.muted);
        Panels.bar(D, ctx, x + 32, y + 5, boxW - 38, 4, breakProgress, theme.panel(0.6),
                theme.accent, theme.accentSoft);
    }

    private static int defaultArmor() {
        return 0xFF8FD3FF;
    }
}
