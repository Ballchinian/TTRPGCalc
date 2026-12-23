import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "stupefied",
    maxLevel: 10,
    defaultDuration: { type: "manual" },
    //fixedValue intentionally absent: statResolution uses effect.number as the penalty (scales with level)
    //"dc" is the spell DC, and the engine derives the spell attack roll from it, so both are covered
    statModifier: { bonusType: "status", affectedStats: ["intChecks", "wisChecks", "chaChecks", "dc"], operation: "subtract" },
    //DC scales with the value (5 + stupefied), unlike the fixed DCs elsewhere
    traitFlatCheck: { trait: "spell", dc: 5, perValue: 1 },
    description: `Your thoughts and instincts are clouded. You take a status penalty equal to this value to Intelligence-, Wisdom-, and Charisma-based checks and DCs, including Will saving throws, spell attack rolls, spell DCs, and skill checks that use these ability modifiers. Any time you attempt to Cast a Spell while stupefied, the spell is disrupted unless you succeed at a flat check with a DC equal to 5 + your stupefied value.`
} satisfies EffectModule;
