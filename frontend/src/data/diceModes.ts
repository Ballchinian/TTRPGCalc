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
] as const;

export type DiceMode = (typeof DICE_MODES)[number]["id"];

export const DICE_MODE_LABELS: Partial<Record<string, string>> = Object.fromEntries(DICE_MODES.map(m => [m.id, m.label]));

export const diceModeLabel = (id: string) => DICE_MODE_LABELS[id] ?? id;
