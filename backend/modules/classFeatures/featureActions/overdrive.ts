import type { ActionTemplate } from "../../../types/action.ts";

//The Crafting check is not simulated, so this always succeeds
export default {
    name: "Overdrive",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "concentrate" }, { name: "inventor" }, { name: "manipulate" }],
    effects: [
        { type: "addCondition", condition: "overdrive", target: "activeActor", adjustBy: "$overdriveDamage", duration: { type: "manual" } },
    ],
    description: "Your Overdrive comes online (assumed success): you deal extra damage on your Strikes until the end of the encounter.",
} satisfies ActionTemplate;
