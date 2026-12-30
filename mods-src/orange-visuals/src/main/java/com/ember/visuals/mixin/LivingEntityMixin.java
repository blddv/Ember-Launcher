package com.ember.visuals.mixin;

import com.ember.visuals.Combat;
import com.ember.visuals.Crosshair;
import com.ember.visuals.DamageNumbers;
import net.minecraft.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Ловит урон по сущностям, чтобы показать числа и посчитать серию.
 *
 * Хук на LivingEntity.setHealth вместо AttackEntityCallback: он видит и урон
 * с сервера, и любой источник (падение, лава, зелья), а не только свои удары.
 * Миксин ничего не меняет в игре — только читает состояние.
 */
@Mixin(LivingEntity.class)
public abstract class LivingEntityMixin {

    @Inject(method = "setHealth", at = @At("HEAD"), require = 0)
    private void ember$trackHealth(float health, CallbackInfo ci) {
        LivingEntity self = (LivingEntity) (Object) this;
//#if mc129
        if (!self.getEntityWorld().isClient()) return;
//#else
        if (!self.getWorld().isClient()) return;
//#endif

        double was = self.getHealth();
        double drop = was - health;
        if (drop <= 0.01) return;

        // Мобы и игроки одинаково: число появляется у их хитбокса
        double x = self.getX();
        double y = self.getBoundingBox().maxY + 0.35;
        double z = self.getZ();
        boolean critical = self.getVelocity().y < -0.05 && self.fallDistance > 0;
        DamageNumbers.add(x, y, z, drop, critical, false);

        // Серия считается только для цели, которая под прицелом
        net.minecraft.client.MinecraftClient mc = net.minecraft.client.MinecraftClient.getInstance();
        if (mc.player != null && self != mc.player) {
            Combat.hit(self, Combat.reachTo(mc, self));
            Crosshair.markHit();
            Combat.healthDropOf(self.getName().getString(), health);
        }
    }
}
