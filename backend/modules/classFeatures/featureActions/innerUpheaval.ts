import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Inner Upheaval",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "monk" }, { name: "focus" }, { name: "concentrate" }],
    //$kiStrikeDice is the number of d6, resolved from classOption.config by hydrateFeatureAction.
    //The stored key keeps the pre-remaster "kiStrike" spelling so saved characters still read.
    effects: [
        { type: "addCondition", condition: "inner-upheaval", target: "activeActor", adjustBy: "$kiStrikeDice", duration: { type: "currentTurn" } },
    ],
    description: "You focus your ki: your next Strike this turn takes a +1 status bonus to the attack roll and deals extra damage, and spends both. Costs a focus point.",
} satisfies ActionTemplate;
