import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Elemental Blast",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "kineticist" }, { name: "attack" }, { name: "concentrate" }],
    check: {
        actorStat: "spellAttack",
        targetStat: "ac",
        reverseOutcome: false,
    },
    outcomes: {
        criticalSuccess: {
            text: "Double damage.",
            effects: [{ type: "damage", number: "$blastDice", damageType: "$blastElement", multiplier: 2 }]
        },
        success: {
            text: "Full damage.",
            effects: [{ type: "damage", number: "$blastDice", damageType: "$blastElement", multiplier: 1 }]
        },
        failure: { text: "Miss.", effects: [] },
        criticalFailure: { text: "Miss.", effects: [] }
    },
    description: "You hurl your element at a foe. Set the dice and the element on the character sheet: an impulse with anything more to it is better built as a spell.",
} satisfies ActionTemplate;
