/*
    The three resolution modes, named once. The same mode was reading as "Avg Die" in settings, "avg"
    on the initiative panel and "Average" in a saved-battle comparison, so a user had no way to tell
    that the three were the same thing.
*/
export const DICE_MODES = [
    {
        id: "avg",
        label: "Average dice",
        hint: "Expected value - probability-weighted averages. Best for theorycrafting; the condition % breakdowns only appear in this mode.",
    },
    {
        id: "luck",
        label: "Rolled dice",
        hint: "Rolls real dice once - a single sample, not an average. Shows how lucky/unlucky the roll was vs expected.",
    },
    {
        id: "choose",
        label: "Chosen outcomes",
        hint: 'You pick each result (crit/hit/miss) per target - for deliberate "what if" scenarios.',
    },
];

export const DICE_MODE_LABELS = Object.fromEntries(DICE_MODES.map(m => [m.id, m.label]));

export const diceModeLabel = (id) => DICE_MODE_LABELS[id] ?? id;
