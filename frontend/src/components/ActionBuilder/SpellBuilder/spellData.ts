import parseDmgDie from "../../../utils/parseDmgDie";
import type { Outcome } from "../../../../../backend/data/outcomeDefs.ts";
import type { ActionEffect, ActionModule, Check, CheckStat, Heightening, Trait } from "../../../../../backend/types/action.ts";
import type { SavedAction } from "../../../store/gameDataStore";
import type { FormErrors } from "../shared/useActionBuilder";
import type { ActionPayload } from "../shared/useSavedActions";

export type SpellOutcomes = Record<Outcome, ActionEffect[]>;

export interface HeighteningDraft {
    interval: number;
    dice: string;
    flat: string | number;
}

export interface SpellDraft {
    name: string;
    tradition: string[];
    traits: Trait[];
    targetType: ActionModule["targetType"];
    actionCost: number;
    basicSave: boolean;
    rank: number;
    heightening: HeighteningDraft;
    check: Check;
    outcomes: SpellOutcomes;
}

export interface SpellFieldsProps {
    form: SpellDraft;
    change: (patch: Partial<SpellDraft>) => void;
}

export const NO_EFFECTS: SpellOutcomes = { criticalSuccess: [], success: [], failure: [], criticalFailure: [] };
const TIERS = Object.keys(NO_EFFECTS) as Outcome[];
const AUTOMATIC: Check = { targetStat: "none", actorStat: "none" };
const ATTACK_TRAIT: Trait = { name: "attack", label: "Attack", data: undefined };
const SAVES: CheckStat[] = ["will", "reflex", "fortitude"];

export const BLANK_SPELL: SpellDraft = {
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
export function withSaveType(targetStat: CheckStat, { traits }: Pick<SpellDraft, "traits">): Pick<SpellDraft, "traits" | "check"> {
    const others = traits.filter(t => t.name !== "attack");
    const attack = traits.find(t => t.name === "attack") ?? ATTACK_TRAIT;
    if (targetStat === "ac") {
        const kept = traits.some(t => t.name === "attack") ? traits : [...others, attack];
        return { traits: kept, check: { targetStat, actorStat: "spellAttack" } };
    }
    return { traits: others, check: { targetStat, actorStat: SAVES.includes(targetStat) ? "dc" : "none" } };
}

export function spellFromSaved(spell: SavedAction): SpellDraft {
    const { dice, flat, interval }: Heightening = spell.heightening ?? {};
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
        outcomes: Object.fromEntries(TIERS.map(tier => [tier, spell.outcomes?.[tier]?.effects ?? []])) as SpellOutcomes,
    };
}

function readHeightening({ interval, dice, flat }: HeighteningDraft): { error?: string; heightening?: Heightening | null } {
    const parsed = dice.trim() ? parseDmgDie(dice) : null;
    const amount = Number(flat) || 0;
    if (parsed?.errors) return { error: parsed.errors.dmgDieNumbers };
    if (!parsed && amount <= 0) return { heightening: null };
    return { heightening: { interval, ...(parsed && { dice: { numRolled: parsed.numRolled, diceRolled: parsed.diceRolled } }), flat: amount } };
}

function effectsProblem(outcomes: SpellOutcomes, isAutomatic: boolean) {
    if (isAutomatic && outcomes.success.length === 0) return "Automatic spells need at least one effect in the Effects (Success) tier.";
    return Object.values(outcomes).some(effects => effects.length > 0) ? null : "At least one effect is required.";
}

export function spellPayload({
    name, tradition, traits, basicSave, rank, check, targetType, actionCost, outcomes, ...form
}: SpellDraft): { errors: FormErrors; payload: ActionPayload } {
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
