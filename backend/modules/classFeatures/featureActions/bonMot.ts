import type { ActionTemplate } from "../../../types/action.ts";

//Wit swashbuckler bravado action (also a Diplomacy skill feat): a quip vs the target's Will DC.
//Bravado payoff is panache on a success.
export default {
    name: "Bon Mot",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "auditory" }, { name: "concentrate" }, { name: "emotion" }, { name: "linguistic" }, { name: "mental" }],
    check: { actorStat: "diplomacy", targetStat: "will", reverseOutcome: false },
    //The penalty is the condition's value, so the two degrees differ only in size
    outcomes: {
        criticalSuccess: { text: "The target takes -3 status to Perception and Will saves.", effects: [
            { type: "addCondition", condition: "bon-mot", adjustBy: 3, target: "targetCharacters", duration: { type: "rounds", remaining: 10 } },
        ]},
        success: { text: "The target takes -2 status to Perception and Will saves.", effects: [
            { type: "addCondition", condition: "bon-mot", adjustBy: 2, target: "targetCharacters", duration: { type: "rounds", remaining: 10 } },
        ]},
        failure: { text: "Your bon mot falls flat.", effects: [] },
        criticalFailure: { text: "Your bon mot rebounds: you take -2 status to Perception and Will saves.", effects: [
            { type: "addCondition", condition: "bon-mot", adjustBy: 2, target: "activeActor", duration: { type: "rounds", remaining: 10 } },
        ]},
    },
    description: "Bon Mot: a Diplomacy check against the target's Will DC, leaving it at -2 status to Perception and Will saves (-3 on a critical success). A critical failure turns the penalty on you. It runs for a minute, ten rounds here, or until the target Retorts. On a success you gain panache.",
} satisfies ActionTemplate;
