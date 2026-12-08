package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.gui.DrawContext;
// 1.21.4–1.21.5 принимают фабрику слоя первой парой аргументов drawTexture
//#if mc124
import net.minecraft.client.render.RenderLayer;
//#endif
//#if mc125
import net.minecraft.client.render.RenderLayer;
//#endif
//#if mc126
import net.minecraft.client.gl.RenderPipelines;
//#endif
//#if mc124
import java.util.function.Function;
//#endif
//#if mc125
import java.util.function.Function;
//#endif
import net.minecraft.util.Identifier;
//#if !mc126
import net.minecraft.util.math.RotationAxis;
//#endif

/**
 * Реализация GameDraw для 1.21.x: DrawContext + MatrixStack.
 * Единственное место, где общий код встречается с этим API.
 */
public final class GameDrawModernCompat implements GameDraw<DrawContext> {
    public static final GameDrawModernCompat INSTANCE = new GameDrawModernCompat();

    private GameDrawModernCompat() {}

    private static TextRenderer tr() {
        return MinecraftClient.getInstance().textRenderer;
    }

    @Override
    public void fill(DrawContext ctx, int x0, int y0, int x1, int y1, int argb) {
        ctx.fill(x0, y0, x1, y1, argb);
    }

    @Override
    public void gradient(DrawContext ctx, int x0, int y0, int x1, int y1, int top, int bottom) {
        ctx.fillGradient(x0, y0, x1, y1, top, bottom);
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
//#if mc126
        // 1.21.6+: пиксельные размеры, матрица GUI — Matrix3x2fStack
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, id, x, y, 0f, 0f, dw, dh, dw, dh);
//#else
//#if mc125
        // 1.21.5: фабрика слоя обязательна, а размеры задаются матрицами.
        ctx.getMatrices().push();
        ctx.getMatrices().translate(x, y, 0);
        ctx.getMatrices().scale((float) dw / uvW, (float) dh / uvH, 1f);
        ctx.drawTexture((Function<Identifier, RenderLayer>) RenderLayer::getGuiTextured, id, 0, 0, u, v, uvW, uvH, texW, texH);
        ctx.getMatrices().pop();
//#endif
//#else
//#if mc124
        ctx.drawTexture((Function<Identifier, RenderLayer>) RenderLayer::getGuiTextured,
                id, x, y, dw, dh, u, v, uvW, uvH, texW, texH);
//#else
        ctx.drawTexture(id, x, y, dw, dh, u, v, uvW, uvH, texW, texH);
//#endif
//#endif
    }

    @Override
    public void scissor(DrawContext ctx, boolean enabled, int x0, int y0, int x1, int y1) {
        if (enabled) ctx.enableScissor(x0, y0, x1, y1);
        else ctx.disableScissor();
    }

    @Override
    public void rotate(DrawContext ctx, float degrees, float px, float py) {
//#if mc126
        var m = ctx.getMatrices();
        m.pushMatrix();
        m.translate(px, py);
        m.rotate((float) Math.toRadians(degrees));
        m.translate(-px, -py);
//#else
        ctx.getMatrices().translate(px, py, 0);
        ctx.getMatrices().multiply(RotationAxis.POSITIVE_Z.rotation((float) Math.toRadians(degrees)));
        ctx.getMatrices().translate(-px, -py, 0);
//#endif
    }

    @Override
    public void push(DrawContext ctx) {
//#if mc126
        ctx.getMatrices().pushMatrix();
//#else
        ctx.getMatrices().push();
//#endif
    }

    @Override
    public void pop(DrawContext ctx) {
//#if mc126
        ctx.getMatrices().popMatrix();
//#else
        ctx.getMatrices().pop();
//#endif
    }

    @Override
    public void scale(DrawContext ctx, float factor) {
//#if mc126
        ctx.getMatrices().scale(factor, factor);
//#else
        ctx.getMatrices().scale(factor, factor, 1f);
//#endif
    }

    @Override
    public int width(String value) {
        return tr().getWidth(value);
    }

    @Override
    public String trim(String value, int maxWidth) {
        return tr().trimToWidth(value, Math.max(0, maxWidth));
    }
}
