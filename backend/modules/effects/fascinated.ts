import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "fascinated",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    //fixedValue: 2 overrides effect.value; fascinated is always exactly -2 regardless of level
    statModifier: { bonusType: "status", affectedStats: ["perception", "skills"], operation: "subtract", fixedValue: 2 },
    description: `You're compelled to focus your attention on something, distracting you from whatever else is going on around you. You take a -2 status penalty to Perception and skill checks, and you can't use actions with the concentrate trait unless they or their intended consequences are related to the subject of your fascination. This condition ends if a creature uses hostile actions against you or your allies.`
} satisfies EffectModule;
