import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Rage",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [
        { name: "barbarian" }, { name: "concentrate" }, { name: "rage" },
        { name: "emotion" }, { name: "mental" },
    ],
    effects: [
        { type: "addCondition", condition: "rage", target: "activeActor", adjustBy: "$rageDamage", duration: { type: "manual" } },
        { type: "tempHP", target: "activeActor", value: "$rageTempHP" },
    ],
    description: "You fly into a rage: gain temporary HP and deal extra damage on melee & unarmed Strikes. Lasts about a minute (remove the rage effect when you stop).",
} satisfies ActionTemplate;
