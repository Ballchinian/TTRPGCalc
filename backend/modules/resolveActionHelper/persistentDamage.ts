import { avgOfDice, exactAvgOfDice, sumOfDice } from "../../utility/diceUtils.ts";
import { buildConditionSource } from "../../utility/conditionSource.ts";
import { isImmuneTo } from "./damageModifiers.ts";
import type { DiceRolling } from "./hitPointEffects.ts";
import type { ActionEffect, ConditionEffect, DamageEffect } from "../../types/action.ts";
import type { Combatant, Defences } from "../../types/combatant.ts";
import type { Duration, Provenance } from "../../types/condition.ts";

interface PersistentDamage {
    effect: DamageEffect;
    type: string;
    slug: string;
    duration: Duration;
}

const persistentDamageIn = (effects: ActionEffect[], char: Defences): PersistentDamage[] => effects.flatMap(effect => {
    if (effect.type !== "damage" || effect.category !== "persistent" || !effect.damageType) return [];
    const type = effect.damageType.toLowerCase().trim();
    if (isImmuneTo(char, type)) return [];
    const dc = effect.recoveryDC;
    return [{ effect, type, slug: `persistent ${type}`, duration: { type: "flatCheck", ...(dc ? { dc } : {}) } }];
});

export function applyPersistentDamage(
    char: Combatant, effects: ActionEffect[], { diceMode, rng }: DiceRolling, provenance: Provenance,
): Combatant {
    return persistentDamageIn(effects, char).reduce((burning, { effect, type, slug, duration }) => {
        const amount = Math.max(1, diceMode === "luck"
            ? sumOfDice(effect.number, effect.multiplier ?? 1, rng)
            : avgOfDice(effect.number, effect.avgMultiplier ?? effect.multiplier ?? 1));
        const standing = burning.effects ?? [];
        const existing = standing.find(e => e.slug === slug);
        //PF2e: persistent damage of one type does not stack, the higher amount stands
        if (existing && amount <= existing.value) return burning;
        return {
            ...burning,
            effects: existing
                ? standing.map(e => (e.slug === slug ? { ...e, value: amount } : e))
                : [...standing, { slug, value: amount, damageType: type, duration, source: buildConditionSource(slug, provenance) }],
        };
    }, char);
}

//The same damage as conditions, for an outcome that is applied only once the player picks it
export const persistentConditions = (effects: ActionEffect[], outcomeMultiplier: number, char: Defences): ConditionEffect[] =>
    persistentDamageIn(effects, char).flatMap(({ effect, type, slug, duration }): ConditionEffect[] => {
        const multiplier = effect.multiplier ?? outcomeMultiplier;
        if (outcomeMultiplier <= 0 || multiplier <= 0) return [];
        return [{
            type: "addCondition", condition: slug, damageType: type, duration,
            adjustBy: Math.max(1, Math.round(avgOfDice(effect.number, multiplier))),
            exactValue: exactAvgOfDice(effect.number, multiplier),
        }];
    });
