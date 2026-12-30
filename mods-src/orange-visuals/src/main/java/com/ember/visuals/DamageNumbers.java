package com.ember.visuals;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/**
 * Всплывающие числа урона и «-N» над собой.
 *
 * Число привязывается к точке мира, а не к кадру: оно остаётся на месте,
 * пока камера крутится, и всплывает вверх.
 *
 * Частиц в мировом пространстве мод не создаёт: рисуются символы, поэтому
 * слабый ПК не получает лишней нагрузки на сетку.
 */
public final class DamageNumbers {
    /** Сколько живёт одно число. */
    private static final long LIFE_MS = 900L;
    private static final int MAX = 40;

    public static final class Pop {
        public final double x, y, z;
        public final String text;
        public final int color;
        public final long bornAt;
        public final boolean critical;

        Pop(double x, double y, double z, String text, int color, boolean critical) {
            this.x = x;
            this.y = y;
            this.z = z;
            this.text = text;
            this.color = color;
            this.bornAt = System.currentTimeMillis();
            this.critical = critical;
        }

        public double progress() {
            return Math.max(0.0, Math.min(1.0, (System.currentTimeMillis() - bornAt) / (double) LIFE_MS));
        }
    }

    private static final List<Pop> POPS = new ArrayList<>();

    private DamageNumbers() {}

    public static void add(double x, double y, double z, double amount, boolean critical, boolean healing) {
        if (amount <= 0.05) return;
        if (POPS.size() >= MAX) POPS.remove(0);
        String text = (healing ? "+" : "-") + trim(amount);
        int color = healing ? 0xFF6BE07A : (critical ? 0xFFFF6A4D : 0xFFFFD25A);
        POPS.add(new Pop(x, y, z, text, color, critical));
    }

    public static List<Pop> active() {
        long now = System.currentTimeMillis();
        for (Iterator<Pop> it = POPS.iterator(); it.hasNext(); ) {
            if (now - it.next().bornAt > LIFE_MS) it.remove();
        }
        return POPS;
    }

    public static void clear() {
        POPS.clear();
    }

    /** «12», «3.5» — без хвостовых нулей и без ложной точности. */
    static String trim(double v) {
        if (Math.abs(v - Math.rint(v)) < 0.05) return String.valueOf((int) Math.rint(v));
        return String.format("%.1f", v);
    }
}
