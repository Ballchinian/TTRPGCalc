import { avgOfDice, exactAvgOfDice } from "../../utility/diceUtils.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import { createDamageBudget } from "./damageModifiers.ts";
import { multiplierTableFor } from "./outcomeMultipliers.ts";
import { persistentConditions } from "./persistentDamage.ts";
import type { ActionEffect } from "../../types/action.ts";
import type { Combatant, Defences } from "../../types/combatant.ts";
import type { ActionEntry, PendingOutcome, RollEntry } from "../../types/resolution.ts";

//The whole and the exact amount are resisted apart, because each spends the target's resistance once
const createBudgets = (char: Defences) => ({ whole: createDamageBudget(char), exact: createDamageBudget(char) });

//Every outcome's damage after the target's defences, for the log to list beside the one that happened
export function withResistedOutcomes(entry: ActionEntry, char: Defences | undefined): ActionEntry {
    if (entry.actionType !== "roll" || !char) return entry;
    const multipliers = multiplierTableFor(entry.reverseOutcome);
    return {
        ...entry,
        outcomeEffects: mapOutcomes(entry.outcomeEffects, (outcome, key) => {
            const { whole, exact } = createBudgets(char);
            const resisted = (effect: ActionEffect): ActionEffect => {
                if (effect.type !== "damage") return effect;
                const multiplier = effect.multiplier ?? multipliers[key];
                const { value, mods } = whole(avgOfDice(effect.number, multiplier), effect.damageType, effect.category);
                return {
                    ...effect,
                    _avgMultiplier: multiplier,
                    _rawDamage: value,
                    _rawDamageExact: exact(exactAvgOfDice(effect.number, multiplier), effect.damageType, effect.category).value,
                    _damageModifiers: mods,
                };
            };
            return { ...outcome, effects: (outcome?.effects ?? []).map(resisted) };
        }),
    };
}

function pendingOutcome(entry: RollEntry, char: Combatant | undefined): PendingOutcome {
    const defences = char ?? {};
    const multipliers = multiplierTableFor(entry.reverseOutcome);
    const resolvedOutcomes = mapOutcomes(entry.resolvedOutcomes, (effects, key) => {
        const { whole, exact } = createBudgets(defences);
        const resisted = (effect: ActionEffect): ActionEffect => {
            if (effect.type !== "damage" || effect.resolvedValue == null) return effect;
            return {
                ...effect,
                resolvedValue: whole(effect.resolvedValue, effect.damageType, effect.category).value,
                exactValue: exact(effect.exactValue ?? effect.resolvedValue, effect.damageType, effect.category).value,
            };
        };
        return [...effects.map(resisted), ...persistentConditions(effects, multipliers[key], defences)];
    });
    return { id: entry.id, side: char?.side, name: entry.name, resolvedOutcomes, chances: entry.chanceOfOutcome };
}

//What each outcome would do to each target, for the player to pick from. Null when there is nothing to pick
export function pendingOutcomesFor(entries: ActionEntry[], targets: Combatant[]): PendingOutcome[] | null {
    const pending = entries.filter(entry => entry.actionType === "roll").filter(entry => entry.isChooseMode)
        .map(entry => pendingOutcome(entry, targets.find(c => c.id === entry.id)));
    return pending.length > 0 ? pending : null;
}
