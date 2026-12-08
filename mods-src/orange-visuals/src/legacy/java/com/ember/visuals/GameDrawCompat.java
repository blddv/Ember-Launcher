package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.RotationAxis;
import org.joml.Matrix4f;

/**
 * Реализация GameDraw для 1.20.1: DrawContext там умеет только текст и текстуры,
 * поэтому заливки и градиенты идут через VertexConsumerProvider тесселятора.
 * Экранные координаты уже в масштабе GUI, поэтому контекст — DrawContext.
 */
public final class GameDrawCompat implements GameDraw<DrawContext> {
    public static final GameDrawCompat INSTANCE = new GameDrawCompat();

    private GameDrawCompat() {}

    private static TextRenderer tr() {
        return MinecraftClient.getInstance().textRenderer;
    }

    private static MatrixStack matrices(DrawContext ctx) {
        return ((ScreenAccessor) ctx).orangevisuals$matrices();
    }

    private static VertexConsumerProvider.Immediate consumers() {
        return MinecraftClient.getInstance().getBufferBuilders().getEntityVertexConsumers();
    }

    private static void quad(DrawContext ctx, int x0, int y0, int x1, int y1,
                             int top, int bottom) {
        Matrix4f m = matrices(ctx).peek().getPositionMatrix();
        var v = consumers().getBuffer(ModRenderLayers.FILL);
        v.vertex(m, (float) x0, (float) y1, 0).color(bottom);
        v.vertex(m, (float) x1, (float) y1, 0).color(bottom);
        v.vertex(m, (float) x1, (float) y0, 0).color(top);
        v.vertex(m, (float) x0, (float) y0, 0).color(top);
        consumers().draw();
    }

    @Override
    public void fill(DrawContext ctx, int x0, int y0, int x1, int y1, int argb) {
        quad(ctx, x0, y0, x1, y1, argb, argb);
    }

    @Override
    public void gradient(DrawContext ctx, int x0, int y0, int x1, int y1, int top, int bottom) {
        quad(ctx, x0, y0, x1, y1, top, bottom);
    }

    @Override
    public void text(DrawContext ctx, String value, int x, int y, int argb) {
        ctx.drawTextWithShadow(tr(), value, x, y, argb);
    }

    @Override
    public void textCentered(DrawContext ctx, String value, int centerX, int y, int argb) {
        ctx.drawCenteredTextWithShadow(tr(), value, centerX, y, argb);
    }

    @Override
    public void texture(DrawContext ctx, Object texture, int x, int y, int dw, int dh,
                        int u, int v, int uvW, int uvH, int texW, int texH) {
        if (!(texture instanceof Identifier id)) return;
        ctx.drawTexture(id, x, y, dw, dh, u, v, uvW, uvH, texW, texH);
    }

    @Override
    public void scissor(DrawContext ctx, boolean enabled, int x0, int y0, int x1, int y1) {
        if (enabled) ctx.enableScissor(x0, y0, x1, y1);
        else ctx.disableScissor();
    }

    @Override
    public void rotate(DrawContext ctx, float degrees, float px, float py) {
        MatrixStack m = matrices(ctx);
        m.translate(px, py, 0);
        m.multiply(RotationAxis.POSITIVE_Z.rotation((float) Math.toRadians(degrees)));
        m.translate(-px, -py, 0);
    }

    @Override
    public void push(DrawContext ctx) {
        matrices(ctx).push();
    }

    @Override
    public void pop(DrawContext ctx) {
        matrices(ctx).pop();
    }

    @Override
    public void scale(DrawContext ctx, float factor) {
        matrices(ctx).scale(factor, factor, 1f);
    }

    @Override
    public int width(String value) {
        return tr().getWidth(value);
    }

    @Override
    public String trim(String value, int maxWidth) {
        return tr().trimToWidth(value, Math.max(0, maxWidth));
    }

    /** Слой заливки без цвета неба и тумана: одинаково выглядит в мире и на экранах. */
    static final class ModRenderLayers {
        static final net.minecraft.client.render.RenderLayer FILL =
                net.minecraft.client.render.RenderLayer.of("orangevisuals_fill",
                        net.minecraft.client.render.VertexFormats.POSITION_COLOR,
                        net.minecraft.client.render.VertexFormat.DrawMode.QUADS, 1536, false, true,
                        net.minecraft.client.render.RenderLayer.MultiPhaseParameters.builder()
                                .program(new net.minecraft.client.render.RenderPhase.ShaderProgram(
                                        net.minecraft.client.render.GameRenderer::getPositionColorProgram))
                                .transparency(net.minecraft.client.render.RenderPhase.TRANSLUCENT_TRANSPARENCY)
                                .writeMaskState(net.minecraft.client.render.RenderPhase.COLOR_MASK)
                                .cull(net.minecraft.client.render.RenderPhase.DISABLE_CULLING)
                                .lightmap(net.minecraft.client.render.RenderPhase.DISABLE_LIGHTMAP)
                                .overlay(net.minecraft.client.render.RenderPhase.DISABLE_OVERLAY_COLOR)
                                .build(false));
    }
}
