import type { ActionTemplate } from "../../../types/action.ts";

//Magus action: enter the Arcane Cascade stance, applying the `arcane-cascade` effect (extra melee
//Strike damage, of the type named by the magus's cascadeDamageType config). Remove the stance effect
//when you leave it.
export default {
    name: "Arcane Cascade",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "concentrate" }, { name: "magus" }, { name: "stance" }],
    effects: [
        { type: "addCondition", condition: "arcane-cascade", target: "activeActor", adjustBy: "$cascadeDamage", duration: { type: "manual" } },
    ],
    description: "You enter an arcane cascade stance: your melee Strikes deal extra damage of the type set on your sheet. Remove the stance when you leave it.",
} satisfies ActionTemplate;
