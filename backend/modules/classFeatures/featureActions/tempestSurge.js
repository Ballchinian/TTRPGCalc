export default {
    name: "Tempest Surge",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "druid" }, { name: "focus" }, { name: "electricity" }, { name: "concentrate" }, { name: "manipulate" }],
    check: {
        actorStat: "dc",
        targetStat: "reflex",
        reverseOutcome: true,
    },
    //Target's POV: a failed save takes the damage and the clumsy, a critical failure doubles the damage
    outcomes: {
        criticalFailure: {
            text: "Double damage and clumsy 2.",
            effects: [
                { type: "damage", number: "$surgeDice", damageType: "electricity", multiplier: 2 },
                { type: "addCondition", condition: "clumsy", adjustBy: 2, duration: { type: "rounds", remaining: 1 } },
            ]
        },
        failure: {
            text: "Full damage and clumsy 1.",
            effects: [
                { type: "damage", number: "$surgeDice", damageType: "electricity", multiplier: 1 },
                { type: "addCondition", condition: "clumsy", adjustBy: 1, duration: { type: "rounds", remaining: 1 } },
            ]
        },
        success: {
            text: "Half damage and no clumsy.",
            effects: [{ type: "damage", number: "$surgeDice", damageType: "electricity", multiplier: 0.5 }]
        },
        criticalSuccess: { text: "No effect.", effects: [] }
    },
    description: "You call down a storm on one creature: electricity damage and clumsy on a failed Reflex save. The storm order's focus spell, and the simplest of them to measure. Costs a focus point.",
};
