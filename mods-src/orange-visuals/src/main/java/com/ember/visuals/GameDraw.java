// Мост между кодом мода и версией Minecraft.
//
// Исходники Orange Visuals общие для нескольких версий игры, а стек отрисовки
// у них разный: в 1.21 HUD рисуется через DrawContext, в 1.20.1 — через
// VertexConsumerProvider. Здесь описано минимальное подмножество операций,
// которого моду достаточно: цвет, прямоугольник, градиент по вертикали,
// текст и текстура. Реализации лежат в GameDrawModernCompat (src/main) и
// GameDrawCompat (src/legacy).
package com.ember.visuals;

/**
 * Абстрактная операция между логикой и версией игры. Общий код никогда не
 * обращается к классам Minecraft напрямую, поэтому одна и та же логика HUD,
 * карты, меню и зума собирается под любую поддерживаемую версию.
 */
public interface GameDraw<T> {
    /** Заливает прямоугольник цветом ARGB. */
    void fill(T ctx, int x0, int y0, int x1, int y1, int argb);

    /** Вертикальный градиент: top сверху, bottom снизу. */
    void gradient(T ctx, int x0, int y0, int x1, int y1, int top, int bottom);

    /** Текст с тенью. Возвращает «ручку» состояния (обычно null), если версия требует его между вызовами. */
    void text(T ctx, String value, int x, int y, int argb);

    /** Текст по центру относительно x. */
    void textCentered(T ctx, String value, int centerX, int y, int argb);

    /** Рисует текстуру размером dw×dh из региона uvW×uvH текстуры texW×texH. */
    void texture(T ctx, Object texture, int x, int y, int dw, int dh, int u, int v, int uvW, int uvH, int texW, int texH);

    /** Включает/выключает обрезку области (за пределами прямоугольника ничего не рисуется). */
    void scissor(T ctx, boolean enabled, int x0, int y0, int x1, int y1);

    /** Сдвигает и поворачивает систему координат: поворот в градусах вокруг (px, py). */
    void rotate(T ctx, float degrees, float px, float py);

    /** Сохраняет состояние матриц. */
    void push(T ctx);

    void pop(T ctx);

    /** Масштабирует систему координат (масштаб HUD). */
    void scale(T ctx, float factor);

    /** Ширина строки в пикселях при текущем масштабе GUI. */
    int width(String value);

    /** Обрезает строку до ширины и добавляет многоточие, если она не помещается. */
    String trim(String value, int maxWidth);
}
