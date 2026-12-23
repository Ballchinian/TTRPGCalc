import type { ActionEffect, ActionModule } from "../../types/action.ts";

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
