import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "bon-mot",
    maxLevel: 3,
    category: "effect",
    //PF2e: lasts one minute, which is ten rounds
    defaultDuration: { type: "rounds", remaining: 10 },
    statModifier: { bonusType: "status", affectedStats: ["perception", "will"], operation: "subtract" },
    description: `A quip has gotten under your skin. You take a status penalty of this size to Perception checks and Will saves. It runs for a minute, which is ten rounds here, or until you Retort: a single action, Diplomacy against the quipper's Will DC.`,
} satisfies EffectModule;
