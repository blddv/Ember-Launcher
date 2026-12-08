package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.util.hit.EntityHitResult;
import net.minecraft.util.math.MathHelper;

/**
 * Боевой контекст: кто под прицелом, сколько у него здоровья и брони,
 * какая была серия попаданий и насколько далеко ударили.
 *
 * Считается между событиями, а не в кадре: урон приходит пакетом, и HUD
 * просто читает последнее состояние.
 */
public final class Combat {
    /** Сколько тиков карточка цели живёт после того, как с неё убрали прицел. */
    private static final int LINGER_TICKS = 40;
    /** Серия сбрасывается, если удары идут реже, чем раз в 2.5 секунды. */
    private static final long COMBO_GAP_MS = 2500L;

    private static LivingEntity target;
    private static int linger = 0;
    private static String targetName = "";
    private static double targetHealth = 0;
    private static double targetMaxHealth = 20;
    private static double targetArmor = 0;
    private static double targetDistance = 0;

    private static double lastTargetHealth = -1;
    private static double lastSelfHealth = -1;

    private static int comboCount = 0;
    private static long lastHitAt = 0L;
    private static double lastReach = 0;
    private static int ticksSinceHit = 999;

    private Combat() {}

    // ---------- тик ----------

    public static void tick(MinecraftClient mc) {
        if (mc.player == null || mc.world == null) {
            clear();
            return;
        }
        LivingEntity found = lookTarget(mc);
        if (found != null) {
            target = found;
            linger = LINGER_TICKS;
            targetName = found.getName().getString();
            targetHealth = found.getHealth();
            targetMaxHealth = Math.max(1.0, found.getMaxHealth());
            targetArmor = found.getArmor();
            targetDistance = Math.sqrt(mc.player.squaredDistanceTo(found));
        } else if (target != null) {
            if (--linger <= 0) clearTarget();
        }

        if (ticksSinceHit < 1000) ticksSinceHit++;
        if (comboCount > 0 && System.currentTimeMillis() - lastHitAt > COMBO_GAP_MS) {
            comboCount = 0;
        }
    }

    /** Считает попадание по цели: серия, дистанция, вспышка карточки. */
    public static void hit(LivingEntity victim, double reach) {
        comboCount++;
        lastHitAt = System.currentTimeMillis();
        lastReach = reach;
        ticksSinceHit = 0;
    }

    /** Запоминает здоровье цели, чтобы посчитать урон между тиками. */
    public static double healthDropOf(String name, double health) {
        if (!name.equals(targetName)) {
            lastTargetHealth = health;
            return 0;
        }
        double drop = lastTargetHealth < 0 ? 0 : Math.max(0.0, lastTargetHealth - health);
        lastTargetHealth = health;
        return drop;
    }

    /** Входящий урон по самому игроку: для чисел урона над собой. */
    public static double selfHealthDrop(double health) {
        double drop = lastSelfHealth < 0 ? 0 : Math.max(0.0, lastSelfHealth - health);
        lastSelfHealth = health;
        return drop;
    }

    // ---------- чтение ----------

    public static boolean hasTarget() {
        return target != null && linger > 0;
    }

    public static LivingEntity target() {
        return hasTarget() ? target : null;
    }

    public static String targetName() {
        return targetName;
    }

    public static double targetHealth() {
        return Math.max(0.0, targetHealth);
    }

    public static double targetMaxHealth() {
        return targetMaxHealth;
    }

    public static double targetHealthRatio() {
        return targetHealth / targetMaxHealth;
    }

    public static double targetArmor() {
        return targetArmor;
    }

    public static double targetDistance() {
        return targetDistance;
    }

    public static int combo() {
        return comboCount > 1 ? comboCount : 0;
    }

    public static double lastReach() {
        return lastReach;
    }

    public static boolean recentHit() {
        return ticksSinceHit < 1000 && System.currentTimeMillis() - lastHitAt < 900L;
    }

    /** Сколько тотемов бессмертия в инвентаре. */
    public static int totems(MinecraftClient mc) {
        if (mc.player == null) return 0;
        int count = 0;
        // main стал приватным в 1.21.x: перебираем слоты через size()/getStack()
        var inv = mc.player.getInventory();
        for (int slot = 0; slot < inv.size(); slot++) {
            ItemStack stack = inv.getStack(slot);
            if (stack.isOf(Items.TOTEM_OF_UNDYING)) count += stack.getCount();
        }
        ItemStack off = mc.player.getOffHandStack();
        if (off.isOf(Items.TOTEM_OF_UNDYING)) count += off.getCount();
        return count;
    }

    private static LivingEntity lookTarget(MinecraftClient mc) {
        if (!(mc.crosshairTarget instanceof EntityHitResult hit)) return null;
        Entity e = hit.getEntity();
        if (!(e instanceof LivingEntity living) || living == mc.player || !living.isAlive()) return null;
        if (mc.player.distanceTo(living) > 24.0) return null;
        return living;
    }

    /** Насколько далеко до центра хитбокса — так считает и сервер. */
    public static double reachTo(MinecraftClient mc, Entity entity) {
        if (mc.player == null || entity == null) return 0;
        double d = mc.player.getEyePos().distanceTo(entity.getBoundingBox().getCenter());
        return MathHelper.clamp(d, 0.0, 64.0);
    }

    /** Цвет карточки: у игроков оранжевый, у мобов нейтральный. */
    public static boolean isPlayerTarget() {
        return target instanceof PlayerEntity;
    }

    private static void clearTarget() {
        target = null;
        linger = 0;
        targetName = "";
    }

    private static void clear() {
        clearTarget();
        lastTargetHealth = -1;
        lastSelfHealth = -1;
        comboCount = 0;
    }
}
