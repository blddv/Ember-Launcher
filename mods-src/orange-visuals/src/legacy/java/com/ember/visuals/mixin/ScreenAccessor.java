package com.ember.visuals.mixin;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.util.math.MatrixStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** В 1.20.1 матрицы DrawContext закрыты, но заливки и поворот карты идут через них. */
@Mixin(DrawContext.class)
public interface ScreenAccessor {
    @Accessor("matrices")
    MatrixStack orangevisuals$matrices();
}
