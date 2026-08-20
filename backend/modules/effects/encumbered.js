export default {
    name: "encumbered",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    /*
        The clumsy 1 encumbered grants, written out rather than applied through clumsy itself: both
        are status penalties to the same rolls, so the higher of the two wins as PF2e expects.
    */
    statModifier: { bonusType: "status", affectedStats: ["dexChecks"], operation: "subtract", fixedValue: 1 },
    description: `You're carrying more weight than you can manage. While encumbered you're clumsy 1 and take a -10-foot penalty to all your Speeds. Speed is not tracked here, so only the clumsy 1 penalty is applied.`
};
