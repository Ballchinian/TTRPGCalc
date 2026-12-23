import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Courageous Anthem",
    type: "automatic",
    targetType: "aoe",
    actionCost: 1,
    traits: [{ name: "concentrate" }, { name: "auditory" }, { name: "emotion" }, { name: "mental" }, { name: "bard" }],
    effects: [
        { type: "addCondition", condition: "inspired-courage", target: "targetCharacters", duration: { type: "manual" } },
    ],
    description: "An inspiring anthem grants selected allies a +1 status bonus to attack rolls and +1 status damage on their Strikes.",
} satisfies ActionTemplate;
