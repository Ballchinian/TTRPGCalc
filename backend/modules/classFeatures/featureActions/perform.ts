import type { ActionTemplate } from "../../../types/action.ts";

export default {
    name: "Perform",
    type: "automatic",
    targetType: "self",
    actionCost: 1,
    traits: [{ name: "concentrate" }],
    outcomes: {
        success: { text: "You perform with flair.", effects: [] },
    },
    description: "Perform: a dazzling flourish. On a success you gain panache.",
} satisfies ActionTemplate;
