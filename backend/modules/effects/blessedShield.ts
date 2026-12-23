import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "blessed-shield",
    maxLevel: 1,
    category: "effect",
    defaultDuration: { type: "rounds", remaining: 1 },
    statModifier: { bonusType: "status", affectedStats: ["ac"], operation: "add", fixedValue: 2 },
    description: `A champion's healing hands have steadied you. You have a +2 status bonus to AC for 1 round.`
} satisfies EffectModule;
