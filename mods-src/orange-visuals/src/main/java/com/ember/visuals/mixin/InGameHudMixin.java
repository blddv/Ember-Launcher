package com.ember.visuals.mixin;

import com.ember.visuals.Config;
import com.ember.visuals.OrangeVisualsClient;
import net.minecraft.client.gui.hud.InGameHud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Скрывает ванильный прицел, когда включён свой (точка/динамический прицел мода). */
@Mixin(InGameHud.class)
public abstract class InGameHudMixin {
    @Inject(method = "renderCrosshair", at = @At("HEAD"), cancellable = true, require = 0)
    private void orangevisuals$hideCrosshair(CallbackInfo ci) {
        Config cfg = OrangeVisualsClient.CONFIG;
        if (cfg.crosshairDot || cfg.hitMarker) {
            ci.cancel();
        }
    }
}
