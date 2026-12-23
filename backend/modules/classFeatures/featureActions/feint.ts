import type { ActionTemplate } from "../../../types/action.ts";

//Fencer swashbuckler bravado action (also a general Deception action): Deception vs the target's
//Perception DC. Bravado payoff is panache on a success.
export default {
    name: "Feint",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "mental" }],
    check: { actorStat: "deception", targetStat: "perception", reverseOutcome: false },
    /*
        The off-guard is one-sided: `against: "opponent"` resolves to the feinter, so nobody else
        benefits from it. A plain success buys the next melee attack only, which is what
        consumedByIncomingStrike spends; a critical success runs to the end of the feinter's next turn.
    */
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
