import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Devise a Stratagem",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "concentrate" }, { name: "investigator" }],
    effects: [
        { type: "addCondition", condition: "devised", target: "activeActor", adjustBy: "$strategicDice", preRollAttack: true, duration: { type: "currentTurn" } },
    ],
    description: "You devise a stratagem: roll the d20 now, and your next Strike with an agile or finesse weapon uses that roll, may roll INT Hit instead, and gains Strategic Strike precision damage. That Strike spends the stratagem, and an unspent one lasts until the end of your turn.",
} satisfies ActionTemplate;
