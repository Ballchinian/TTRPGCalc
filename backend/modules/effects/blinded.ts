import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "blinded",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    //fixedValue: 4 overrides effect.value; blinded is always exactly -4 regardless of level
    statModifier: { bonusType: "status", affectedStats: ["perception"], operation: "subtract", fixedValue: 4 },
    //Everything is hidden from a blinded creature, so its own attacks take the hidden DC 11 flat check
    traitFlatCheck: { trait: "attack", dc: 11 },
    description: `You can't see. All normal terrain is difficult terrain to you. You can't detect anything using vision. You automatically critically fail Perception checks that require you to be able to see, and if vision is your only precise sense you take a -4 status penalty to Perception checks. You are immune to visual effects. Blinded overrides dazzled.`
} satisfies EffectModule;
