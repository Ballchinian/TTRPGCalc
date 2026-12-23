import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "encumbered",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    //PF2e: the first is clumsy 1, a status penalty like clumsy itself so the two do not stack
    statModifiers: [
        { bonusType: "status", affectedStats: ["dexChecks"], operation: "subtract", fixedValue: 1 },
        { bonusType: "status", affectedStats: ["speed"], operation: "subtract", fixedValue: 10 },
    ],
    description: `You're carrying more weight than you can manage. While encumbered you're clumsy 1 and take a -10-foot penalty to all your Speeds. Nothing here spends Speed, so the penalty shows on the stat rather than shortening a move.`
} satisfies EffectModule;
