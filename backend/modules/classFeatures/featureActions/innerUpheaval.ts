import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Inner Upheaval",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "monk" }, { name: "focus" }, { name: "concentrate" }],
    //The stored key keeps the pre-remaster "kiStrike" name so saved characters still load
    effects: [
        { type: "addCondition", condition: "inner-upheaval", target: "activeActor", adjustBy: "$kiStrikeDice", duration: { type: "currentTurn" } },
    ],
    description: "You focus your ki: your next Strike this turn takes a +1 status bonus to the attack roll and deals extra damage, and spends both. Costs a focus point.",
} satisfies ActionTemplate;
