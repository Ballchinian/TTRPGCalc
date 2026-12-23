import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Divine Font Heal",
    type: "automatic",
    targetType: "single",
    actionCost: 2,
    traits: [{ name: "cleric" }, { name: "healing" }, { name: "manipulate" }, { name: "concentrate" }],
    //$fontHealDice is resolved from the actor's classOption.config by hydrateFeatureAction
    effects: [
        { type: "healing", number: "$fontHealDice" },
    ],
    description: "The extra Heal spells a divine font grants, cast with two actions on a single target. Spends a font slot rather than a prepared one: track the count yourself.",
} satisfies ActionTemplate;
