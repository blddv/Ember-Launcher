package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.entity.EquipmentSlot;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.item.ItemStack;
import net.minecraft.registry.Registries;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.hit.HitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.world.World;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Источники строк HUD: один вызов собирает все включённые значения.
 * Строки кэшируются вызывающим кодом (HudOverlay), поэтому здесь важна
 * только корректность, а не частота вызовов.
 */
public final class HudItems {
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("HH:mm:ss");
    private static final String[] COMPASS = {"S", "SW", "W", "NW", "N", "NE", "E", "SE"};

    private HudItems() {}

    /** Строки «ключ: значение» в порядке отображения. */
    public static Map<String, String> collect(MinecraftClient mc, Config cfg) {
        Map<String, String> out = new LinkedHashMap<>();
        if (cfg.hudFps) out.put("fps", "FPS " + mc.getCurrentFps());
        if (cfg.hudCoords) {
            BlockPos p = mc.player.getBlockPos();
            out.put("coords", "XYZ " + p.getX() + " " + p.getY() + " " + p.getZ());
        }
        if (cfg.hudDirection) out.put("direction", "Курс " + compass(mc.player.getYaw()));
        if (cfg.hudClock) out.put("clock", LocalTime.now().format(CLOCK));
        if (cfg.hudTime && mc.world != null) out.put("time", "Время " + gameClock(mc.world));
        if (cfg.hudSpeed) {
            double v = Math.hypot(mc.player.getVelocity().x, mc.player.getVelocity().z) * 20.0;
            out.put("speed", String.format("Скорость %.1f бл/с", v));
        }
        if (cfg.hudBiome && mc.world != null) {
            String b = biomeName(mc);
            if (!b.isEmpty()) out.put("biome", "Биом " + b);
        }
        if (cfg.hudMemory) {
            Runtime rt = Runtime.getRuntime();
            long used = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
            long max = rt.maxMemory() / (1024 * 1024);
            out.put("ram", "RAM " + used + "/" + max + " МБ");
        }
        if (cfg.hudCps) out.put("cps", "CPS " + Clicks.lmb() + " / " + Clicks.rmb());
        if (cfg.hudPing) {
            PlayerListEntry entry = mc.getNetworkHandler() == null ? null
                    : mc.getNetworkHandler().getPlayerListEntry(mc.player.getUuid());
            out.put("ping", "Пинг " + (entry == null ? "—" : entry.getLatency() + " мс"));
        }
        if (cfg.hudArmor) {
            ItemStack chest = mc.player.getEquippedStack(EquipmentSlot.CHEST);
            if (!chest.isEmpty() && chest.isDamageable()) {
                int left = chest.getMaxDamage() - chest.getDamage();
                int pct = (int) Math.round(100.0 * left / Math.max(1, chest.getMaxDamage()));
                out.put("armor", "Броня " + pct + "%");
            }
        }
        if (cfg.hudTarget) {
            String target = blockUnderCrosshair(mc);
            if (!target.isEmpty()) out.put("target", "Цель " + target);
        }
        if (cfg.hudSession) out.put("session", "Сессия " + fmt(Session.seconds()));
        return out;
    }

    /** Активные зелья: имя, уровень и остаток времени. */
    public static List<String> potions(MinecraftClient mc) {
        List<String> lines = new ArrayList<>();
        for (StatusEffectInstance e : mc.player.getStatusEffects()) {
            String name = e.getEffectType().value().getName().getString();
            lines.add(name + " " + (e.getAmplifier() + 1) + " " + fmt(e.getDuration() / 20.0));
        }
        return lines;
    }

    private static String blockUnderCrosshair(MinecraftClient mc) {
        if (!(mc.crosshairTarget instanceof BlockHitResult hit) || mc.crosshairTarget.getType() != HitResult.Type.BLOCK) {
            return "";
        }
        BlockPos p = hit.getBlockPos();
        String id = Registries.BLOCK.getId(mc.world.getBlockState(p).getBlock()).getPath();
        return id.replace('_', ' ') + " · " + p.getX() + " " + p.getY() + " " + p.getZ();
    }

    static String biomeName(MinecraftClient mc) {
        try {
            return mc.world.getBiome(mc.player.getBlockPos()).getKey()
                    .map(k -> net.minecraft.text.Text.translatable(k.getValue().toTranslationKey("biome")).getString())
                    .orElse("");
        } catch (Exception e) {
            return "";
        }
    }

    /** Игровое время в формате суток Minecraft (0 — рассвет, 6000 — полдень). */
    static String gameClock(World world) {
        long day = world.getTimeOfDay() % 24000L;
        long hours = ((day / 1000L) + 6L) % 24L;
        long minutes = (day % 1000L) * 60L / 1000L;
        return String.format("%02d:%02d", hours, minutes);
    }

    /** Восемь румбов вместо четырёх: «N» и «NE» точнее показывают взгляд. */
    static String compass(float yaw) {
        int idx = Math.round(((yaw % 360) + 360) % 360 / 45f) % COMPASS.length;
        return COMPASS[idx];
    }

    public static String fmt(double seconds) {
        long s = (long) seconds;
        if (s >= 3600) return String.format("%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60);
        return String.format("%d:%02d", s / 60, s % 60);
    }
}
