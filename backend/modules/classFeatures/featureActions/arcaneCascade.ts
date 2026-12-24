import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Arcane Cascade",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "concentrate" }, { name: "magus" }, { name: "stance" }],
    effects: [
        { type: "addCondition", condition: "arcane-cascade", target: "activeActor", adjustBy: "$cascadeDamage", duration: { type: "manual" } },
    ],
    description: "You enter an arcane cascade stance: your melee Strikes deal extra damage of the type set on your sheet, and you resist as much damage from spells. Remove the stance when you leave it.",
} satisfies ActionTemplate;
