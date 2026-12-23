import parseDmgDie from "../../../utils/parseDmgDie";

export const NO_EFFECTS = { criticalSuccess: [], success: [], failure: [], criticalFailure: [] };
const TIERS = Object.keys(NO_EFFECTS);
const AUTOMATIC = { targetStat: "none", actorStat: "none" };
const ATTACK_TRAIT = { name: "attack", label: "Attack", data: undefined };
const SAVES = ["will", "reflex", "fortitude"];

export const BLANK_SPELL = {
    name: "",
    tradition: [],
    traits: [],
    targetType: "single",
    actionCost: 1,
    basicSave: false,
    rank: 1,
    heightening: { interval: 1, dice: "", flat: "" },
    check: { targetStat: "will", actorStat: "dc" },
    outcomes: NO_EFFECTS,
};

//A spell attack rolls the caster's spell attack modifier, and always carries the attack trait
export function withSaveType(targetStat, { traits }) {
    const others = traits.filter(t => t.name !== "attack");
    const attack = traits.find(t => t.name === "attack") ?? ATTACK_TRAIT;
    if (targetStat === "ac") {
        const kept = traits.some(t => t.name === "attack") ? traits : [...others, attack];
        return { traits: kept, check: { targetStat, actorStat: "spellAttack" } };
    }
    return { traits: others, check: { targetStat, actorStat: SAVES.includes(targetStat) ? "dc" : "none" } };
}

export function spellFromSaved(spell) {
    const { dice, flat, interval } = spell.heightening ?? {};
    return {
        name: spell.name,
        tradition: spell.tradition ?? [],
        traits: spell.traits ?? [],
        targetType: spell.targetType ?? "single",
        actionCost: spell.actionCost ?? 1,
        basicSave: spell.basicSave ?? false,
        rank: spell.rank ?? 1,
        heightening: { interval: interval ?? 1, dice: dice ? `${dice.numRolled}d${dice.diceRolled}` : "", flat: flat || "" },
        check: spell.type === "automatic" ? AUTOMATIC : spell.check ?? BLANK_SPELL.check,
        outcomes: Object.fromEntries(TIERS.map(tier => [tier, spell.outcomes?.[tier]?.effects ?? []])),
    };
}

function readHeightening({ interval, dice, flat }) {
    const parsed = dice.trim() ? parseDmgDie(dice) : null;
    const amount = Number(flat) || 0;
    if (parsed?.errors) return { error: parsed.errors.dmgDieNumbers };
    if (!parsed && amount <= 0) return { heightening: null };
    const { numRolled, diceRolled } = parsed ?? {};
    return { heightening: { interval, ...(parsed && { dice: { numRolled, diceRolled } }), flat: amount } };
}

function effectsProblem(outcomes, isAutomatic) {
    if (isAutomatic && outcomes.success.length === 0) return "Automatic spells need at least one effect in the Effects (Success) tier.";
    return Object.values(outcomes).some(effects => effects.length > 0) ? null : "At least one effect is required.";
}

export function spellPayload({ name, tradition, traits, basicSave, rank, check, targetType, actionCost, outcomes, ...form }) {
    const isAutomatic = check.targetStat === "none";
    const { heightening, error } = readHeightening(form.heightening);
    const effects = effectsProblem(outcomes, isAutomatic);
    return {
        errors: { ...(effects && { effects }), ...(error && { heightening: error }) },
        payload: {
            name,
            type: isAutomatic ? "automatic" : "roll",
            category: "spell",
            tradition,
            traits,
            basicSave,
            rank,
            heightening,
            ...(!isAutomatic && { check }),
            targetType,
            actionCost,
            outcomes: Object.fromEntries(TIERS.map(tier => [tier, { effects: outcomes[tier] }])),
        },
    };
}
