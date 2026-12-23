import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "confused",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    offGuard: true,
    description: `You attack indiscriminately. You use all your actions to Strike or cast offensive cantrips, targeting a random creature within reach or range, and you can't Delay, Ready, or use reactions. You are off-guard and don't treat anyone as an ally. Each time you take damage from an attack or spell, you can attempt a DC 11 flat check to end the condition.`
} satisfies EffectModule;
