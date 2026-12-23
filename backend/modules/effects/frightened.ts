import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "frightened",
    maxLevel: 10,
    defaultDuration: { type: "decrement" },
    //fixedValue intentionally absent: statResolution uses effect.number as the penalty (scales with level)
    statModifier: { bonusType: "status", affectedStats: ["checks", "dcs"], operation: "subtract" },
    description: `You're gripped by fear and struggle to control your nerves. You take a status penalty equal to this value to all your checks and DCs. The value decreases by 1 at the end of each of your turns. With no initiative order rolled there are no turns to hang that on, so it decreases once at the end of the round instead.`
} satisfies EffectModule;
