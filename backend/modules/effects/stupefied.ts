import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "stupefied",
    maxLevel: 10,
    defaultDuration: { type: "manual" },
    //Spell attack rolls are derived from dc, so this covers them too
    statModifier: { bonusType: "status", affectedStats: ["intChecks", "wisChecks", "chaChecks", "dc"], operation: "subtract" },
    traitFlatCheck: { trait: "spell", dc: 5, perValue: 1 },
    description: `Your thoughts and instincts are clouded. You take a status penalty equal to this value to Intelligence-, Wisdom-, and Charisma-based checks and DCs, including Will saving throws, spell attack rolls, spell DCs, and skill checks that use these attribute modifiers. Any time you attempt to Cast a Spell while stupefied, the spell is disrupted unless you succeed at a flat check with a DC equal to 5 + your stupefied value.`
} satisfies EffectModule;
