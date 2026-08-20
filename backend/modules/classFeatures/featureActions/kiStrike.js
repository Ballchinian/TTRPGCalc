export default {
    name: "Ki Strike",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "monk" }, { name: "focus" }, { name: "concentrate" }],
    //$kiStrikeDice is the number of d6, resolved from classOption.config by hydrateFeatureAction
    effects: [
        { type: "addCondition", condition: "ki-strike", target: "activeActor", adjustBy: "$kiStrikeDice", duration: { type: "currentTurn" } },
    ],
    description: "You focus your ki: your next Strike this turn takes a +1 status bonus to the attack roll and deals extra damage. Costs a focus point.",
};
