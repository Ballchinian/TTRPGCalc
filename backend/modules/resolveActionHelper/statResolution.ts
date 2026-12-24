import { effectModules } from "../effects/effectModules/effectModules.ts";
import STAT_EXPANSIONS from "../effects/statExpansions.ts";
import { addToStat } from "../../utility/statAccess.ts";
import type { Combatant, StatChange } from "../../types/combatant.ts";
import type { AppliedCondition } from "../../types/condition.ts";
import type { StatModifier } from "../../types/effect.ts";
import type { CombatStats } from "../../types/stats.ts";

type BonusTypes = Record<string, number>;

interface AttackBonuses {
    attack?: BonusTypes;
    damage?: BonusTypes;
}

//By stat, except that "weapon" and "dc" split theirs into attack and damage
export type Bonuses = Record<string, BonusTypes | AttackBonuses>;

interface TypedBonus {
    add: number;
    subtract: number;
    addSource: string | null;
    subtractSource: string | null;
}

type BonusesByStat = Record<string, Record<string, TypedBonus>>;

const typedByHand = (bonusType: string, value: number): TypedBonus => ({
    add: Math.max(0, value),
    subtract: Math.max(0, -value),
    addSource: value > 0 ? `${bonusType} bonus` : null,
    subtractSource: value < 0 ? `${bonusType} penalty` : null,
});

const bonusesByHand = (bonuses: Record<string, BonusTypes>): BonusesByStat => Object.fromEntries(
    Object.entries(bonuses).map(([stat, byType]) => [stat, Object.fromEntries(
        Object.entries(byType).map(([type, value]) => [type, typedByHand(type, value)])
    )])
);

//PF2e: bonuses of one type do not stack, so only the highest of each type counts
function addConditionModifier(byStat: BonusesByStat, modifier: StatModifier, effect: AppliedCondition): void {
    const { affectedStats, bonusType, operation, fixedValue, minValueForStat } = modifier;
    const amount = fixedValue ?? effect.value;
    for (const stat of new Set(affectedStats.flatMap(key => STAT_EXPANSIONS[key] ?? [key]))) {
        if (amount < (minValueForStat?.[stat] ?? 0)) continue;
        byStat[stat] ??= {};
        const bonus = byStat[stat][bonusType] ??= { add: 0, subtract: 0, addSource: null, subtractSource: null };
        if (operation === "add" && amount > bonus.add) Object.assign(bonus, { add: amount, addSource: effect.slug });
        if (operation === "subtract" && amount > bonus.subtract) Object.assign(bonus, { subtract: amount, subtractSource: effect.slug });
    }
}

function modifiersOf(effect: AppliedCondition): StatModifier[] {
    const module = effectModules[effect.slug?.toLowerCase()];
    return module?.statModifiers ?? (module?.statModifier ? [module.statModifier] : []);
}

const changesFrom = (byType: Record<string, TypedBonus>): StatChange[] =>
    Object.entries(byType).flatMap(([type, { add, subtract, addSource, subtractSource }]) => [
        ...(addSource ? [{ source: addSource, valueChange: add, type }] : []),
        ...(subtractSource ? [{ source: subtractSource, valueChange: -subtract, type }] : []),
    ]);

//A weapon's attack bonus counts for both attack stats, and a spell's for the DC its attack roll comes from
function flattenBonuses(bonuses: Bonuses): Record<string, BonusTypes> {
    const { weapon, dc }: Record<string, AttackBonuses | undefined> = bonuses;
    const flat = { ...bonuses } as Record<string, BonusTypes>;
    if (weapon?.attack) {
        flat.strHit = { ...flat.strHit, ...weapon.attack };
        flat.dexHit = { ...flat.dexHit, ...weapon.attack };
        delete flat.weapon;
    }
    if (dc?.attack) {
        const { attack, damage: _damage, ...rest } = dc;
        flat.dc = { ...rest, ...attack };
    }
    return flat;
}

//`opponentId` is the creature on the other side of the action, the only one a one-sided condition counts against
export default function applyStatChanges(
    bonuses: Bonuses, character: Combatant, opponentId: string | null = null, ignoredSlug: string | null = null,
): Combatant {
    const byStat = bonusesByHand(flattenBonuses(bonuses));
    for (const effect of character.effects ?? []) {
        if (effect.slug === ignoredSlug) continue;
        if (effect.against && !(opponentId && effect.against.includes(opponentId))) continue;
        for (const modifier of modifiersOf(effect)) addConditionModifier(byStat, modifier, effect);
    }

    const { attributes, saves, skills } = character.stats ?? {};
    const stats: CombatStats = { ...character.stats, attributes: { ...attributes }, saves: { ...saves }, skills: { ...skills } };
    const breakdown: Record<string, StatChange[]> = {};
    for (const [stat, byType] of Object.entries(byStat)) {
        const changes = changesFrom(byType);
        if (changes.length === 0) continue;
        addToStat(stats, stat, changes.reduce((sum, { valueChange }) => sum + valueChange, 0));
        breakdown[stat] = changes;
    }
    return { ...character, stats, _breakdown: breakdown };
}
