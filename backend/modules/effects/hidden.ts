import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "hidden",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    targetFlatCheck: { dc: 11 },
    /*
        Both halves are applied. Who cannot see you is the `against` list: naming nobody means nobody
        can, so every creature this one attacks is off-guard to it. The off-guard belongs to the pair
        rather than to either creature, so it is derived per roll and never stored (resolveActionHelper).
    */
    description: `A creature knows roughly where you are but cannot see you. It must succeed at a DC 11 flat check to target you at all, and it is off-guard to you. Name who cannot see you when you apply this; naming nobody means nobody can.`
} satisfies EffectModule;
