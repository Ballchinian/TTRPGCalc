import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "grabbed",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    offGuard: true,
    traitFlatCheck: { trait: "manipulate", dc: 5 },
    description: `You're held in place by another creature, giving you the off-guard and immobilized conditions. If you attempt a manipulate action while grabbed, you must succeed at a DC 5 flat check or it is lost; roll the check after spending the action, but before any effects are applied.`
} satisfies EffectModule;
