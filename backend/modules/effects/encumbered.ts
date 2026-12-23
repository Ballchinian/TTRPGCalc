import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "encumbered",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    /*
        The clumsy 1 encumbered grants, written out rather than applied through clumsy itself: both
        are status penalties to the same rolls, so the higher of the two wins as PF2e expects. The
        Speed penalty is a second modifier because it is a different number off a different stat.
    */
    statModifiers: [
        { bonusType: "status", affectedStats: ["dexChecks"], operation: "subtract", fixedValue: 1 },
        { bonusType: "status", affectedStats: ["speed"], operation: "subtract", fixedValue: 10 },
    ],
    description: `You're carrying more weight than you can manage. While encumbered you're clumsy 1 and take a -10-foot penalty to all your Speeds. Nothing here spends Speed, so the penalty shows on the stat rather than shortening a move.`
} satisfies EffectModule;
