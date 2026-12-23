import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "hidden",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    targetFlatCheck: { dc: 11 },
    description: `A creature knows roughly where you are but cannot see you. It must succeed at a DC 11 flat check to target you at all, and it is off-guard to you. Name who cannot see you when you apply this; naming nobody means nobody can.`
} satisfies EffectModule;
