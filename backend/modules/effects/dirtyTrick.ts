import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "dirty-trick",
    maxLevel: 1,
    category: "effect",
    defaultDuration: { type: "manual" },
    /*
        The Speed half of a Rascal's Dirty Trick, kept apart from the clumsy the action also applies
        because the two end on different terms. Circumstance, so it stacks with the status penalty
        encumbered takes off the same stat.
    */
    statModifier: { bonusType: "circumstance", affectedStats: ["speed"], operation: "subtract", fixedValue: 10 },
    description: `A rascal's dirty trick has fouled your footing: you take a -10-foot circumstance penalty to your Speed. Nothing here spends Speed, so the penalty shows on the stat rather than shortening a move.`,
} satisfies EffectModule;
