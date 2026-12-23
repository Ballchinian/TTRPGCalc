import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "blinded",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    statModifier: { bonusType: "status", affectedStats: ["perception"], operation: "subtract", fixedValue: 4 },
    //PF2e: everything is hidden from a blinded creature, so its own attacks need the hidden flat check
    traitFlatCheck: { trait: "attack", dc: 11 },
    description: `You can't see. All normal terrain is difficult terrain to you. You can't detect anything using vision. You automatically critically fail Perception checks that require you to be able to see, and if vision is your only precise sense you take a -4 status penalty to Perception checks. You are immune to visual effects. Blinded overrides dazzled.`
} satisfies EffectModule;
