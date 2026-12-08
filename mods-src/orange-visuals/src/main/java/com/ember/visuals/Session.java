package com.ember.visuals;

/** Время, проведённое в мире за запуск игры. */
public final class Session {
    private static long worldSeconds = 0L;
    private static long startedAt = 0L;
    private static boolean inWorld = false;

    private Session() {}

    /** Вызывается каждый клиентский тик. */
    public static void tick(boolean playing) {
        long now = System.currentTimeMillis();
        if (playing && !inWorld) {
            inWorld = true;
            startedAt = now;
        } else if (!playing && inWorld) {
            inWorld = false;
            worldSeconds += (now - startedAt) / 1000L;
        }
    }

    /** Секунды в мире за сессию. */
    public static long seconds() {
        long total = worldSeconds;
        if (inWorld) total += (System.currentTimeMillis() - startedAt) / 1000L;
        return total;
    }
}
