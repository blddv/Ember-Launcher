package com.ember.visuals.mixin;

import com.ember.visuals.Presence;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.render.entity.EntityRenderer;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Добавляет отметку только к уже отображаемому сервером имени игрока. */
@Mixin(EntityRenderer.class)
public abstract class EntityRendererMixin {
    @ModifyVariable(method = "renderLabelIfPresent", at = @At("HEAD"), argsOnly = true, ordinal = 0, require = 0)
    private Text orangevisuals$presenceLabel(Text value, Entity entity, Text original,
                                             MatrixStack matrices, VertexConsumerProvider consumers,
                                             int light, float tickDelta) {
        // Метка только у игроков, которые сами включили обмен присутствием.
        if (entity instanceof PlayerEntity && Presence.isPeer(entity.getUuid())) {
            return Text.literal(Presence.label()).formatted(Formatting.GOLD).append(value);
        }
        return value;
    }
}
