/*
    The recap's display flags, grouped by the question each one answers, and the presets that set a
    whole reading at once. Lives here rather than in the recap component because the store holds the
    flags (settings.recapToggles) and needs the same defaults.

    Every preset lists every key, so the current flags can be matched back to a preset name exactly.
*/

export const TOGGLE_GROUPS = [
    {
        id: "attribution",
        label: "Attribution",
        hint: "Who or what the damage came from.",
        toggles: [
            {
                key: "buffs",
                label: "Buffs",
                desc: "Show how much damage conditions (buffs and debuffs) added or removed compared to a clean baseline.",
            },
            {
                key: "actions",
                label: "Actions",
                desc: "Show a per-action summary: total damage dealt and conditions applied by each action this round.",
            },
            {
                key: "critSpec",
                label: "Crit Spec",
                desc: "Show what each weapon's critical specialization did after a critical hit - extra damage, conditions, or save results.",
            },
            {
                key: "dmgModifiers",
                label: "Resistance/Weakness",
                desc: "Show resistance, weakness, and immunity sub-rows for each attack that had damage modified by the target's traits.",
            },
        ],
    },
    {
        id: "probability",
        label: "Probability",
        hint: "How likely the result was, and what it would have been otherwise.",
        toggles: [
            {
                key: "successRate",
                label: "Success Rate",
                desc: "How much the combined success + crit success rate changed compared to without conditions. Above 1 = hitting more often. Not applicable in lucky die mode.",
            },
            {
                key: "hypotheticals",
                label: "Hypotheticals",
                desc: "What each roll would have done under a debuff it did not face: off-guard, frightened, clumsy, or the target saving one degree better. Each one is costed on its own, so they are alternatives rather than a total.",
            },
            {
                key: "luck",
                label: "Luck",
                desc: "Lucky die mode only: how much damage each actor dealt above or below the statistical average. Positive = lucky, negative = unlucky.",
            },
        ],
    },
    {
        id: "dice",
        label: "Dice detail",
        hint: "The numbers behind each roll.",
        toggles: [
            {
                key: "thresholds",
                label: "Thresholds",
                desc: "Show the minimum die roll needed for each outcome tier [cf: x, f: y, s: z, cs: w].",
            },
            {
                key: "map",
                label: "MAP",
                desc: "Show the Multiple Attack Penalty applied to each attack roll.",
            },
        ],
    },
];

export const ALL_TOGGLE_DEFS = TOGGLE_GROUPS.flatMap(g => g.toggles);
export const TOGGLE_KEYS = ALL_TOGGLE_DEFS.map(t => t.key);

const allOff = () => Object.fromEntries(TOGGLE_KEYS.map(k => [k, false]));
const view = (on) => ({ ...allOff(), ...Object.fromEntries(on.map(k => [k, true])) });

export const RECAP_PRESETS = [
    {
        id: "debuffs",
        label: "What did my debuffs do",
        desc: "What each condition was worth in damage, how much it moved the hit chance, and what one more debuff would have added.",
        toggles: view(["buffs", "successRate", "hypotheticals"]),
    },
    {
        id: "damage",
        label: "Where the damage came from",
        desc: "Damage per action, what crit specialization added, and what the targets' resistances and weaknesses did to it.",
        toggles: view(["buffs", "actions", "critSpec", "dmgModifiers"]),
    },
    {
        id: "dice",
        label: "How the dice fell",
        desc: "The roll needed for each tier, the attack penalty applied, and how far the rolls landed from average.",
        toggles: view(["successRate", "thresholds", "map", "luck"]),
    },
    {
        id: "everything",
        label: "Everything",
        desc: "Every row the recap can show.",
        toggles: view(TOGGLE_KEYS),
    },
];

//The reading a fresh install opens on: this app exists to answer the debuff question
export const RECAP_TOGGLE_DEFAULTS = RECAP_PRESETS[0].toggles;

//Which preset the current flags are, or null when they have been adjusted away from all of them
export function matchingPreset(toggles = {}) {
    return RECAP_PRESETS.find(p => TOGGLE_KEYS.every(k => !!toggles[k] === !!p.toggles[k]))?.id ?? null;
}
