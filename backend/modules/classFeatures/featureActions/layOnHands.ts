import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Lay on Hands",
    type: "automatic",
    targetType: "single",
    actionCost: 1,
    traits: [{ name: "champion" }, { name: "focus" }, { name: "healing" }, { name: "manipulate" }],
    //$layOnHandsHeal is resolved from the actor's classOption.config by hydrateFeatureAction
    effects: [
        { type: "healing", number: "$layOnHandsHeal" },
        { type: "addCondition", condition: "blessed-shield", duration: { type: "rounds", remaining: 1 } },
    ],
    description: "Your hands become suffused with positive energy. A willing living target regains Hit Points and gains a +2 status bonus to AC for 1 round. Costs a focus point.",
} satisfies ActionTemplate;
