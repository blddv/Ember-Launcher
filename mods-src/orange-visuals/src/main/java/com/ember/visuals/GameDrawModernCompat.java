package com.ember.visuals;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.gui.DrawContext;
//#if mc1215
import net.minecraft.client.gui.navigation.ScreenRectangle;
import net.minecraft.client.gui.render.state.GuiTextRenderState;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.text.Text;
import java.util.function.Function;
//#endif
import net.minecraft.util.Identifier;
import net.minecraft.util.math.RotationAxis;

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
//#if mc1215
        // 1.21.5: текст идёт через GuiRenderState (кэш GUI), drawTextWithShadow убран.
        ctx.state.addText(new GuiTextRenderState(tr(), Text.literal(value).asOrderedText(),
                ctx.getMatrices().peek().getPositionMatrix(), x, y, argb, 0, true, false,
                new ScreenRectangle(x, y, tr().getWidth(value), tr().fontHeight)));
//#else
        ctx.drawTextWithShadow(tr(), value, x, y, argb);
//#endif
    }

    @Override
    public void textCentered(DrawContext ctx, String value, int centerX, int y, int argb) {
//#if mc1215
        text(ctx, value, centerX - tr().getWidth(value) / 2, y, argb);
//#else
        ctx.drawCenteredTextWithShadow(tr(), value, centerX, y, argb);
//#endif
    }

    @Override
    public void texture(DrawContext ctx, Object texture, int x, int y, int dw, int dh,
                        int u, int v, int uvW, int uvH, int texW, int texH) {
        if (!(texture instanceof Identifier id)) return;
        ctx.getMatrices().push();
        ctx.getMatrices().translate(x, y, 0);
        ctx.getMatrices().scale((float) dw / uvW, (float) dh / uvH, 1f);
        ctx.drawTexture(id, 0, 0, u, v, uvW, uvH, texW, texH);
        ctx.getMatrices().pop();
    }

    @Override
    public void scissor(DrawContext ctx, boolean enabled, int x0, int y0, int x1, int y1) {
        if (enabled) ctx.enableScissor(x0, y0, x1, y1);
        else ctx.disableScissor();
    }

    @Override
    public void rotate(DrawContext ctx, float degrees, float px, float py) {
        ctx.getMatrices().translate(px, py, 0);
        ctx.getMatrices().multiply(RotationAxis.POSITIVE_Z.rotation((float) Math.toRadians(degrees)));
        ctx.getMatrices().translate(-px, -py, 0);
    }

    @Override
    public void push(DrawContext ctx) {
        ctx.getMatrices().push();
    }

    @Override
    public void pop(DrawContext ctx) {
        ctx.getMatrices().pop();
    }

    @Override
    public void scale(DrawContext ctx, float factor) {
        ctx.getMatrices().scale(factor, factor, 1f);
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
