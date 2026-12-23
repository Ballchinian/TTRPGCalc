import type { ActionTemplate } from "../../../types/action.ts";

//Investigator action: devise a stratagem so your next Strike gains Strategic Strike precision damage
//(the `devised` effect, whose value = the number of d6), may roll INT Hit in place of its usual
//attack stat, and uses the d20 preRollAttack rolls here. That Strike spends the whole effect.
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
