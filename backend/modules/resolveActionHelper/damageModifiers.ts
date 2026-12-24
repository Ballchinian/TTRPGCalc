import type { DamageCategory, DamageModifier } from "../../types/action.ts";
import type { DamageAdjustment, Defences } from "../../types/combatant.ts";

type MaybeText = string | null | undefined;
type MaybeCategory = DamageCategory | null;

interface Budget {
    weakness: number;
    resistance: number;
    weaknessValue: number;
    resistanceValue: number;
}

export const isImmuneTo = (char: Defences, name: MaybeText): boolean =>
    !!name && (char.immunities ?? []).some(i => i.toLowerCase() === name.toLowerCase());

const valueAgainst = (adjustments: DamageAdjustment[] | undefined, type: string) =>
    (adjustments ?? []).find(a => a.damageType.toLowerCase() === type)?.value ?? 0;

//PF2e applies weakness before resistance, and immunity to a category such as precision stops the whole instance
export function applyDamageModifiers(rawDamage: number, damageType: MaybeText, char: Defences, category: MaybeCategory = null): number {
    if (rawDamage <= 0) return rawDamage;
    if (isImmuneTo(char, category) || isImmuneTo(char, damageType)) return 0;
    if (!damageType) return rawDamage;
    const type = damageType.toLowerCase();
    return Math.max(0, rawDamage + valueAgainst(char.weaknesses, type) - valueAgainst(char.resistances, type));
}

function spendBudget(rawDamage: number, budget: Budget) {
    const mods: DamageModifier[] = [];
    let damage = rawDamage;
    if (budget.weakness > 0) {
        damage += budget.weakness;
        mods.push({ kind: "weakness", value: budget.weaknessValue, delta: budget.weakness });
        budget.weakness = 0;
    }
    const absorbed = Math.min(damage, budget.resistance);
    if (absorbed > 0) {
        damage -= absorbed;
        budget.resistance -= absorbed;
        mods.push({ kind: "resistance", value: budget.resistanceValue, delta: -absorbed });
    }
    return { value: Math.max(0, damage), mods };
}

//`resistanceToAll` covers every type. PF2e uses only the highest resistance that applies, and applies it to each type apart
//PF2e resists a Strike's damage of one type once, however many dice it came from. `scale` is the chance of the outcome in `groupKey`
export function createDamageBudget(char: Defences, resistanceToAll = 0) {
    const budgets = new Map<string, Budget>();
    return function applyToInstance(
        rawDamage: number, damageType?: MaybeText, category?: MaybeCategory, groupKey = "", scale = 1,
    ): { value: number; mods: DamageModifier[] } {
        if (rawDamage <= 0) return { value: rawDamage, mods: [] };
        if (isImmuneTo(char, category) || isImmuneTo(char, damageType)) {
            return { value: 0, mods: [{ kind: "immunity", delta: -rawDamage }] };
        }

        const type = (damageType ?? "").toLowerCase();
        const key = `${groupKey}|${type}`;
        let budget = budgets.get(key);
        if (!budget) {
            const weaknessValue = valueAgainst(char.weaknesses, type);
            const resistanceValue = Math.max(resistanceToAll, valueAgainst(char.resistances, type));
            budget = { weakness: weaknessValue * scale, resistance: resistanceValue * scale, weaknessValue, resistanceValue };
            budgets.set(key, budget);
        }
        return spendBudget(rawDamage, budget);
    };
}
