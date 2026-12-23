import type { ActionEffect, ActionModule } from "../../types/action.ts";

/*
    The way out of a Bon Mot: a quip back, as a single action, Diplomacy against the quipper's Will
    DC. Global rather than granted by a class, because anyone can be on the receiving end of one.
    Only the degrees PF2e names do anything: it says the penalty ends on a success and nothing about
    what a failure costs, so a failed retort spends the action and no more.
*/
const endTheQuip: ActionEffect = { type: "removeCondition", condition: "bon-mot", target: "activeActor" };

export default {
    name: "Retort",
    type: "roll",
    targetType: "single",
    traits: [{ name: "auditory" }, { name: "concentrate" }, { name: "emotion" }, { name: "linguistic" }, { name: "mental" }],
    check: {
        actorStat: "diplomacy",
        targetStat: "will",
        reverseOutcome: false,
    },
    outcomes: {
        criticalSuccess: {
            text: "Your quip lands and the penalty ends.",
            effects: [endTheQuip],
        },
        success: {
            text: "Your quip lands and the penalty ends.",
            effects: [endTheQuip],
        },
        failure: {
            text: "Your quip falls flat and the penalty stands.",
            effects: [],
        },
        criticalFailure: {
            text: "Your quip falls flat and the penalty stands.",
            effects: [],
        },
    },
    description: "You answer a Bon Mot with a quip of your own. Choose the creature whose Bon Mot is on you and attempt a Diplomacy check against its Will DC. On a success the status penalty to your Perception checks and Will saves ends. Target the quipper: the action reads their Will DC, and the penalty it removes is on you either way.",
} satisfies ActionModule;
