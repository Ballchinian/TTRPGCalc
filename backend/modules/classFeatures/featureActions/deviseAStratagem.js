//Investigator action: devise a stratagem so your next Strike gains Strategic Strike precision damage
//(the `devised` effect, whose value = the number of d6), may roll INT Hit in place of its usual
//attack stat, and uses the d20 preRollAttack rolls here. Remove `devised` after the Strike
//(auto-consume on Strike is a future refinement).
export default {
    name: "Devise a Stratagem",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "concentrate" }, { name: "investigator" }],
    effects: [
        { type: "addCondition", condition: "devised", target: "activeActor", adjustBy: "$strategicDice", preRollAttack: true, duration: { type: "manual" } },
    ],
    description: "You devise a stratagem: roll the d20 now, and your next Strike with an agile or finesse weapon uses that roll, may roll INT Hit instead, and gains Strategic Strike precision damage. Remove the 'devised' effect after the Strike.",
};
