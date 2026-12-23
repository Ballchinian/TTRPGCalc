import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Dirty Trick",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "attack" }, { name: "manipulate" }],
    check: { actorStat: "thievery", targetStat: "reflex", reverseOutcome: false },
    //PF2e: a critical success lasts until the target Interacts, which is not tracked, so it is removed by hand
    outcomes: {
        criticalSuccess: { text: "Clumsy 1 and -10 ft Speed until the target spends an Interact action to clear it.", effects: [
            { type: "addCondition", condition: "clumsy", adjustBy: 1, target: "targetCharacters", duration: { type: "manual" } },
            { type: "addCondition", condition: "dirty-trick", target: "targetCharacters", duration: { type: "manual" } },
        ]},
        success: { text: "Clumsy 1 and -10 ft Speed for 1 round.", effects: [
            { type: "addCondition", condition: "clumsy", adjustBy: 1, target: "targetCharacters", duration: { type: "rounds", remaining: 1 } },
            { type: "addCondition", condition: "dirty-trick", target: "targetCharacters", duration: { type: "rounds", remaining: 1 } },
        ]},
        failure: { text: "Your dirty trick fails.", effects: [] },
        criticalFailure: { text: "Your dirty trick backfires and you fall prone.", effects: [
            { type: "addCondition", condition: "prone", target: "activeActor", duration: { type: "manual" } },
        ]},
    },
    description: "A Rascal's Dirty Trick: a Thievery check against the target's Reflex DC that counts as an attack, leaving the target clumsy 1 and -10 feet of Speed. On a success you gain panache.",
} satisfies ActionTemplate;
