import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Drink a Mutagen",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "alchemist" }, { name: "manipulate" }],
    //$mutagenDamage is resolved from the actor's classOption.config by hydrateFeatureAction
    effects: [
        { type: "addCondition", condition: "mutagen", target: "activeActor", adjustBy: "$mutagenDamage", duration: { type: "manual" } },
    ],
    description: "You drink a bestial mutagen: melee and unarmed Strikes deal extra damage and your AC drops by 1. Lasts about ten minutes (remove the mutagen effect when it wears off).",
} satisfies ActionTemplate;
