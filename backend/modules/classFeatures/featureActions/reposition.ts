import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Reposition",
    type: "roll",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "attack" }, { name: "manipulate" }],
    check: { actorStat: "athletics", targetStat: "fortitude", reverseOutcome: false },
    outcomes: {
        criticalSuccess: { text: "You move the target up to 10 feet.", effects: [] },
        success: { text: "You move the target up to 5 feet.", effects: [] },
        failure: { text: "You fail to move the target.", effects: [] },
        criticalFailure: { text: "You lose your balance, and the target can move you 5 feet.", effects: [] },
    },
    description: "Reposition: an Athletics check against the target's Fortitude DC that counts as an attack, moving the target 5 feet (10 on a critical success). On a success you gain panache.",
} satisfies ActionTemplate;
