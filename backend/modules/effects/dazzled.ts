import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "dazzled",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    //Everything is concealed to a dazzled creature, so its own attacks take the concealed DC 5 flat check
    traitFlatCheck: { trait: "attack", dc: 5 },
    description: `Your eyes are overstimulated. If vision is your only precise sense, all creatures and objects are concealed from you, so your attacks against them need a DC 5 flat check to succeed.`
} satisfies EffectModule;
