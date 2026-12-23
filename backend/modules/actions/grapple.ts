import type { ActionModule } from "../../types/action.ts";

export default {
    name: "Grapple",
    type: "roll",
    targetType: "single",
    traits: [{ name: "attack" }],
    check: {
        actorStat: "athletics",
        targetStat: "fortitude",
        reverseOutcome: false,
    },
    outcomes: {
        criticalSuccess: {
            text: "Your target is restrained until the end of your next turn unless you move or your target Escapes.",
            effects: [
                { type: "addCondition", condition: "restrained", duration: { type: "endOfNextTurn" }, target: "targetCharacters" }
            ]
        },
        success: {
            text: "Your target is grabbed until the end of your next turn unless you move or your target Escapes.",
            effects: [
                { type: "addCondition", condition: "grabbed", duration: { type: "endOfNextTurn" }, target: "targetCharacters" }
            ]
        },
        failure: {
            text: "You fail to grab your target. If you already had the target grabbed or restrained using a Grapple, those conditions on the target end.",
            effects: [
                { type: "removeCondition", condition: "grabbed", target: "targetCharacters" },
                { type: "removeCondition", condition: "restrained", target: "targetCharacters" }
            ]
        },
        criticalFailure: {
            text: "If you already had the target grabbed or restrained, it breaks free. Your target can either grab you, as if it succeeded at using the Grapple action against you, or force you to fall and land prone.",
            effects: [
                { type: "removeCondition", condition: "grabbed", target: "targetCharacters" },
                { type: "removeCondition", condition: "restrained", target: "targetCharacters" },
                { type: "addCondition", condition: "prone", duration: { type: "manual" }, target: "activeActor" }
            ]
        }
    },
    description: "Attempt an Athletics check against the target's Fortitude DC. You can Grapple a target you already have grabbed or restrained without having a hand free."
} satisfies ActionModule;
