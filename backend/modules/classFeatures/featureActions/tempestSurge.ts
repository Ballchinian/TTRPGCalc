import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Tempest Surge",
    type: "roll",
    targetType: "single",
    actionCost: 2,
    basicSave: true,
    traits: [{ name: "druid" }, { name: "focus" }, { name: "electricity" }, { name: "concentrate" }, { name: "manipulate" }],
    check: {
        actorStat: "dc",
        targetStat: "reflex",
        reverseOutcome: true,
    },
    /*
        Target's POV: a failed save takes the damage, clumsy 2 and 1 persistent electricity, and a
        critical failure doubles only the initial damage. multiplier:1 on the persistent instance
        keeps it at 1 point on a critical failure rather than doubling with the rest.
    */
    outcomes: {
        criticalFailure: {
            text: "Double damage, clumsy 2 and 1 persistent electricity.",
            effects: [
                { type: "damage", number: "$surgeDice", damageType: "electricity", multiplier: 2 },
                { type: "damage", number: { numRolled: 0, diceRolled: 1, modifier: 1 }, damageType: "electricity", category: "persistent", multiplier: 1 },
                { type: "addCondition", condition: "clumsy", adjustBy: 2, duration: { type: "rounds", remaining: 1 } },
            ]
        },
        failure: {
            text: "Full damage, clumsy 2 and 1 persistent electricity.",
            effects: [
                { type: "damage", number: "$surgeDice", damageType: "electricity", multiplier: 1 },
                { type: "damage", number: { numRolled: 0, diceRolled: 1, modifier: 1 }, damageType: "electricity", category: "persistent", multiplier: 1 },
                { type: "addCondition", condition: "clumsy", adjustBy: 2, duration: { type: "rounds", remaining: 1 } },
            ]
        },
        success: {
            text: "Half damage and no clumsy.",
            effects: [{ type: "damage", number: "$surgeDice", damageType: "electricity", multiplier: 0.5 }]
        },
        criticalSuccess: { text: "No effect.", effects: [] }
    },
    description: "You call down a storm on one creature: electricity damage with a basic Reflex save, plus clumsy 2 and 1 persistent electricity damage on a failed save. The storm order's focus spell, and the simplest of them to measure. Two actions and a focus point.",
} satisfies ActionTemplate;
