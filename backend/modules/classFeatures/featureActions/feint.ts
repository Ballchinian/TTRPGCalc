import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Feint",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "mental" }],
    check: { actorStat: "deception", targetStat: "perception", reverseOutcome: false },
    outcomes: {
        criticalSuccess: { text: "The target is off-guard to you until the end of your next turn.", effects: [
            { type: "addCondition", condition: "off-guard", target: "targetCharacters", against: "opponent", duration: { type: "endOfNextTurn" } },
        ]},
        success: { text: "The target is off-guard against your next melee attack.", effects: [
            { type: "addCondition", condition: "off-guard", target: "targetCharacters", against: "opponent", consumedByIncomingStrike: true, duration: { type: "endOfNextTurn" } },
        ]},
        failure: { text: "Your feint fails.", effects: [] },
        criticalFailure: { text: "You are off-guard to the target until the end of your next turn.", effects: [
            { type: "addCondition", condition: "off-guard", target: "activeActor", against: "opponent", duration: { type: "endOfNextTurn" } },
        ]},
    },
    description: "Feint: a Deception check against the target's Perception DC. Success leaves the target off-guard against your next melee attack, a critical success until the end of your next turn, and a critical failure leaves you off-guard to it instead. On a success you gain panache.",
} satisfies ActionTemplate;
