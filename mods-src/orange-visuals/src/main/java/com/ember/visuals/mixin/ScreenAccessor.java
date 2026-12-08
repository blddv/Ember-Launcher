package com.ember.visuals.mixin;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.util.math.MatrixStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Доступ к матрицам DrawContext: в 1.21 их убрали из публичного API, а сдвиг и поворот нужны карте. */
@Mixin(DrawContext.class)
public interface ScreenAccessor {
    @Accessor("matrices")
    MatrixStack orangevisuals$matrices();
}
