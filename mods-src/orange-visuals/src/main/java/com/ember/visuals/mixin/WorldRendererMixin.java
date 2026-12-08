package com.ember.visuals.mixin;

import com.ember.visuals.WorldFx;
import net.minecraft.client.render.Camera;
import net.minecraft.client.render.GameRenderer;
import net.minecraft.client.render.LightmapTextureManager;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.client.util.math.MatrixStack;
import org.joml.Matrix4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Точка входа мирового слоя: сразу после отрисовки мира рисуются числа урона,
 * кольцо дальности, траектория и рамка блока. Отдельного прохода рендера у мода
 * нет, поэтому хук стоит здесь, а не в HUD.
 */
@Mixin(WorldRenderer.class)
public abstract class WorldRendererMixin {

    @Inject(method = "render", at = @At("RETURN"), require = 0)
    private void ember$worldFx(MatrixStack matrices, float tickDelta, long limitTime,
                               boolean renderBlockOutline, Camera camera, GameRenderer gameRenderer,
                               LightmapTextureManager lightmap, Matrix4f projection, CallbackInfo ci) {
        WorldFx.render(matrices, camera, tickDelta);
    }
}
