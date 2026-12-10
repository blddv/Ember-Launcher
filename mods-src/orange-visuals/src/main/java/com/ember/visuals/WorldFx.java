package com.ember.visuals;

//#if mc129
import net.fabricmc.fabric.api.client.rendering.v1.world.WorldRenderContext;
import com.mojang.blaze3d.vertex.PoseStack;
//#else
import net.fabricmc.fabric.api.client.rendering.v1.WorldRenderContext;
//#endif
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.render.Camera;
import net.minecraft.client.render.LightmapTextureManager;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.item.Items;
import net.minecraft.item.BowItem;
import net.minecraft.item.CrossbowItem;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.hit.EntityHitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Vec3d;
import org.joml.Matrix4f;

/**
 * Мировой слой мода: числа урона, кольцо дальности удара и траектория брошенного
 * снаряда. Всё рисуется поверх мира линиями и текстом, без моделей и без частиц.
 *
 * Вызывается из WorldRenderEvents.AFTER_ENTITIES: там уже есть матрицы камеры,
 * тик-дельта и открытые vertex consumers мира.
 */
public final class WorldFx {

    private WorldFx() {}

    /**
     * Вход из WorldRenderEvents.AFTER_ENTITIES: матрицы уже сдвинуты к камере,
     * vertex consumers мира открыты. Свой буфер не создаём — рисуем рядом с
     * сущностями, чтобы не конфликтовать с их отрисовкой.
     */
    public static void render(WorldRenderContext context) {
//#if mc129
        // 1.21.9: контекст отдаёт PoseStack, камеру — рендерер мира, тик-дельту
        // берём у дельта-трекера (RenderTickCounter переименован в DeltaTracker).
        PoseStack stack = context.matrices();
        Camera camera = context.worldRenderer().getCamera();
        VertexConsumerProvider consumers = context.consumers();
        if (stack == null || camera == null || consumers == null) return;
        try {
            float tick = MinecraftClient.getInstance().getRenderTickCounter().getDynamicDeltaTicks();
            renderAt(stack::last, camera, tick, consumers);
        } catch (Throwable ignored) {
            // Косметика не должна ронять игру.
        }
    }

    /** 1.21.9: рисуем по одной матрице — PoseStack в общем коде не нужен. */
    private static void renderAt(MatrixStack.Entry legacyEntry, Camera camera, float tickDelta,
                                 VertexConsumerProvider consumers) {
        MinecraftClient mc = MinecraftClient.getInstance();
        Config cfg = OrangeVisualsClient.CONFIG;
        if (mc.player == null || mc.world == null || mc.options.hudHidden) return;
        if (!cfg.hitRange && !cfg.trajectory && !cfg.damageNumbers && !cfg.blockOutline) return;
        // Матрица события уже в системе координат камеры: мировые точки
        // вычитаем позицию камеры сами. MatrixStack.Entry собираем сами:
        // в 1.21.9 вершинам нужна только матрица.
        Matrix4f matrix = legacyEntry.getPositionMatrix();
        MatrixStack.Entry entry = new MatrixStack.Entry(matrix, null);
        Vec3d cam = camera.getPos();
        VertexConsumer buffer = consumers.getBuffer(RenderLayer.getLines());
        Theme theme = Theme.of(cfg);
        if (cfg.hitRange) hitRange(mc, buffer, entry, theme, tickDelta, cam);
        if (cfg.trajectory) trajectory(mc, buffer, entry, theme, cam);
        if (cfg.blockOutline) blockOutline(mc, buffer, entry, theme, cam);
        if (cfg.damageNumbers) numbers(mc, entry, mc.textRenderer, cam, consumers);
    }

    /** 1.21.1–1.21.8: контекст отдаёт готовый MatrixStack и камеру. */
    private static void renderLegacyContext(WorldRenderContext context) {
        MatrixStack matrices = context.matrixStack();
        Camera camera = context.camera();
        VertexConsumerProvider consumers = context.consumers();
        if (matrices == null || camera == null || consumers == null) return;
        // Мир рисуется в чужом проходе рендера (в том числе под Sodium): исключение
        // отсюда уронило бы игру, поэтому слой изолирован.
        try {
            float tickDelta;
            //#if mc125
            // 1.21.5+ (и 1.21.6+) переименовали метод тик-дельты.
            tickDelta = context.tickCounter().getTickProgress(false);
            //#else
            tickDelta = context.tickCounter().getTickDelta(false);
            //#endif
            render(matrices, camera, tickDelta, consumers);
        } catch (Throwable ignored) {
            // Мод косметический: молча пропускаем кадр, а не падаем.
        }
//#else
        renderLegacyContext(context);
//#endif
    }

    private static void render(MatrixStack matrices, Camera camera, float tickDelta,
                               VertexConsumerProvider consumers) {
        MinecraftClient mc = MinecraftClient.getInstance();
        Config cfg = OrangeVisualsClient.CONFIG;
        if (mc.player == null || mc.world == null || mc.options.hudHidden) return;
        if (!cfg.hitRange && !cfg.trajectory && !cfg.damageNumbers && !cfg.blockOutline) return;

        Vec3d cam = camera.getPos();
        // Матрицы события уже сдвинуты к камере (без неё координаты вершин),
        // поэтому мировые точки переводим в систему координат камеры сами.
        matrices.push();
        matrices.translate(-cam.x, -cam.y, -cam.z);
        RenderLayer lines = RenderLayer.getLines();
        VertexConsumer buffer = consumers.getBuffer(lines);
        TextRenderer text = mc.textRenderer;
        Theme theme = Theme.of(cfg);

        MatrixStack.Entry entry = matrices.peek();
        if (cfg.hitRange) hitRange(mc, buffer, entry, theme, tickDelta, Vec3d.ZERO);
        if (cfg.trajectory) trajectory(mc, buffer, entry, theme, Vec3d.ZERO);
        if (cfg.blockOutline) blockOutline(mc, buffer, entry, theme, Vec3d.ZERO);

        if (cfg.damageNumbers) numbers(mc, matrices, text, cam, consumers);
        matrices.pop();
    }

    /** Кольцо на земле: радиус удара вокруг игрока, цвет — по здоровью игрока. */
    private static void hitRange(MinecraftClient mc, VertexConsumer buffer, MatrixStack.Entry entry,
                                 Theme theme, float tickDelta, Vec3d cam) {
        double reach = 3.0;
        double y = mc.player.getY() + 0.05;
//#if mc125
        // С 1.21.5 позиция прошлого кадра — lastRenderX/lastRenderZ.
        double cx = mc.player.lastRenderX + (mc.player.getX() - mc.player.lastRenderX) * tickDelta;
        double cz = mc.player.lastRenderZ + (mc.player.getZ() - mc.player.lastRenderZ) * tickDelta;
//#else
        // 1.21.1–1.21.4: позиция прошлого тика лежит в prevX/prevZ.
        double cx = mc.player.prevX + (mc.player.getX() - mc.player.prevX) * tickDelta;
        double cz = mc.player.prevZ + (mc.player.getZ() - mc.player.prevZ) * tickDelta;
//#endif
        int color = Panels.alpha(0xFF000000 | (theme.accent & 0xFFFFFF), 0.55);
        // 1.21.9 не даёт сдвинуть матрицу: переводим точки в систему камеры сами.
        ring(buffer, entry, cx - cam.x, y - cam.y, cz - cam.z, reach, color);
    }

    /** Траектория предмета в руке: точки по той же формуле, что у сервера. */
    private static void trajectory(MinecraftClient mc, VertexConsumer buffer, MatrixStack.Entry entry,
                                   Theme theme, Vec3d cam) {
        var stack = mc.player.getMainHandStack();
        var item = stack.getItem();
        if (!(item instanceof BowItem) && !(item instanceof CrossbowItem)
                && !stack.isOf(Items.ENDER_PEARL)
                && !stack.isOf(Items.SNOWBALL)
                && !stack.isOf(Items.EGG)
                && !stack.isOf(Items.SPLASH_POTION)) {
            return;
        }
        // Жемчуг летит медленнее стрел: скорость подобрана под ванильные значения
        double speed = stack.isOf(Items.ENDER_PEARL) ? 1.5 : 3.0;
        Vec3d eye = mc.player.getEyePos();
        Vec3d dir = mc.player.getRotationVec(1.0f);
        double x = eye.x - cam.x, y = eye.y - cam.y, z = eye.z - cam.z;
        double vx = dir.x * speed, vy = dir.y * speed, vz = dir.z * speed;
        int color = Panels.alpha(theme.accentSoft, 0.7);
        double px = x, py = y, pz = z;
        for (int i = 0; i < 48; i++) {
            vy -= 0.05;
            vx *= 0.99;
            vz *= 0.99;
            x += vx * 0.05;
            y += vy * 0.05;
            z += vz * 0.05;
            if (i % 2 == 0) {
                segment(buffer, entry, px, py, pz, x, y, z, color);
            }
            px = x;
            py = y;
            pz = z;
            if (mc.world != null
                    && !mc.world.getBlockState(BlockPos.ofFloored(x + cam.x, y + cam.y, z + cam.z)).isAir()) break;
        }
    }

    /** Рамка блока под прицелом: четыре ребра верхней грани. */
    private static void blockOutline(MinecraftClient mc, VertexConsumer buffer, MatrixStack.Entry entry,
                                     Theme theme, Vec3d cam) {
        if (!(mc.crosshairTarget instanceof BlockHitResult hit)) return;
        Box box = mc.world.getBlockState(hit.getBlockPos()).getOutlineShape(mc.world, hit.getBlockPos())
                .getBoundingBox().offset(hit.getBlockPos()).expand(0.002);
        int color = Panels.alpha(theme.accent, 0.9);
        double x0 = box.minX - cam.x, y0 = box.minY - cam.y, z0 = box.minZ - cam.z;
        double x1 = box.maxX - cam.x, y1 = box.maxY - cam.y, z1 = box.maxZ - cam.z;
        segment(buffer, entry, x0, y0, z0, x1, y0, z0, color);
        segment(buffer, entry, x1, y0, z0, x1, y0, z1, color);
        segment(buffer, entry, x1, y0, z1, x0, y0, z1, color);
        segment(buffer, entry, x0, y0, z1, x0, y0, z0, color);
        segment(buffer, entry, x0, y1, z0, x1, y1, z0, color);
        segment(buffer, entry, x1, y1, z0, x1, y1, z1, color);
        segment(buffer, entry, x1, y1, z1, x0, y1, z1, color);
        segment(buffer, entry, x0, y1, z1, x0, y1, z0, color);
        segment(buffer, entry, x0, y0, z0, x0, y1, z0, color);
        segment(buffer, entry, x1, y0, z0, x1, y1, z0, color);
        segment(buffer, entry, x1, y0, z1, x1, y1, z1, color);
        segment(buffer, entry, x0, y0, z1, x0, y1, z1, color);
    }

    /** Числа урона: экранная позиция считается через матрицы камеры. */
    private static void numbers(MinecraftClient mc, MatrixStack matrices, TextRenderer text, Vec3d cam,
                               VertexConsumerProvider consumers) {
        var list = DamageNumbers.active();
        if (list.isEmpty()) return;
        for (DamageNumbers.Pop pop : list) {
            double t = pop.progress();
            // После сдвига на -cam точка мира берётся как есть
            matrices.push();
            matrices.translate(pop.x, pop.y + t * 0.9, pop.z);
            matrices.multiply(mc.gameRenderer.getCamera().getRotation());
            float scale = popScale(pop);
            matrices.scale(-scale, -scale, scale);
            drawNumber(text, pop, matrices.peek().getPositionMatrix(), popColor(pop), consumers);
            matrices.pop();
        }
    }

    /** 1.21.9: у контекста только одна матрица — собираем её сами на кадр. */
    private static void numbers(MinecraftClient mc, MatrixStack.Entry entry, TextRenderer text, Vec3d cam,
                               VertexConsumerProvider consumers) {
        var list = DamageNumbers.active();
        if (list.isEmpty()) return;
        Matrix4f base = entry.getPositionMatrix();
        for (DamageNumbers.Pop pop : list) {
            double t = pop.progress();
            Matrix4f matrix = new Matrix4f(base)
                    .translate((float) (pop.x - cam.x), (float) (pop.y + t * 0.9 - cam.y), (float) (pop.z - cam.z))
                    .rotate(mc.gameRenderer.getCamera().getRotation());
            float scale = popScale(pop);
            matrix.scale(-scale, -scale, scale);
            drawNumber(text, pop, matrix, popColor(pop), consumers);
        }
    }

    /** Подпись TextRenderer.draw различается: в 1.21.9 тип слоя заменён флагом. */
    private static void drawNumber(TextRenderer text, DamageNumbers.Pop pop, Matrix4f matrix,
                                   int argb, VertexConsumerProvider consumers) {
        float x = -text.getWidth(pop.text) / 2f;
//#if mc129
        // 1.21.9: TextLayerType → boolean clearSrc, координаты света — int
        text.draw(pop.text, x, 0, argb, true, matrix, consumers, true, 0, LightmapTextureManager.MAX_LIGHT_COORDINATE);
//#else
        text.draw(pop.text, x, 0, argb, true, matrix, consumers,
                TextRenderer.TextLayerType.SEE_THROUGH, 0, LightmapTextureManager.MAX_LIGHT_COORDINATE);
//#endif
    }

    private static float popScale(DamageNumbers.Pop pop) {
        return 0.025f * (1.0f + (pop.critical ? 0.25f : 0.0f) * (float) (1.0 - pop.progress()));
    }

    private static int popColor(DamageNumbers.Pop pop) {
        double t = pop.progress();
        int alpha = (int) (255 * (1.0 - t * t));
        return (alpha << 24) | (pop.color & 0xFFFFFF);
    }

    // ---------- линии ----------

    private static void ring(VertexConsumer buffer, MatrixStack.Entry entry, double cx, double y, double cz,
                             double radius, int color) {
        int steps = 48;
        for (int i = 0; i < steps; i++) {
            double a0 = (Math.PI * 2 * i) / steps;
            double a1 = (Math.PI * 2 * (i + 1)) / steps;
            segment(buffer, entry,
                    cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius,
                    cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius, color);
        }
    }

    private static void segment(VertexConsumer buffer, MatrixStack.Entry entry,
                                double x0, double y0, double z0, double x1, double y1, double z1, int argb) {
        float dx = (float) (x1 - x0), dy = (float) (y1 - y0), dz = (float) (z1 - z0);
        float len = (float) Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (len < 1e-5f) return;
        dx /= len;
        dy /= len;
        dz /= len;
        Matrix4f matrix = entry.getPositionMatrix();
        buffer.vertex(matrix, (float) x0, (float) y0, (float) z0).color(argb).normal(entry, dx, dy, dz);
        buffer.vertex(matrix, (float) x1, (float) y1, (float) z1).color(argb).normal(entry, dx, dy, dz);
    }

    /** Дополнительные сведения для отладки наведения: кого видит игрок сейчас. */
    static LivingEntity currentTarget(MinecraftClient mc) {
        Entity e = mc.crosshairTarget instanceof EntityHitResult hit ? hit.getEntity() : null;
        return e instanceof LivingEntity living ? living : null;
    }
}
