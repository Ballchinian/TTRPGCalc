export const DICE_MODES = [
    {
        id: "avg",
        label: "Average dice",
        hint: "Expected value - probability-weighted averages. Best for theorycrafting.",
    },
    {
        id: "luck",
        label: "Rolled dice",
        hint: "Rolls real dice once - a single sample, not an average.",
    },
    {
        id: "choose",
        label: "Chosen outcomes",
        hint: 'You pick each result (crit/hit/miss) per target - for deliberate "what if" scenarios.',
    },
];

export const DICE_MODE_LABELS = Object.fromEntries(DICE_MODES.map(m => [m.id, m.label]));

export const diceModeLabel = (id) => DICE_MODE_LABELS[id] ?? id;
