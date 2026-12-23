import { avgOfDice } from "../../utility/diceUtils.ts";
import { OUTCOME_KEYS, MULTIPLIER_TABLE, type Outcome, type OutcomeTable } from "../../data/outcomeDefs.ts";
import { applyDamageModifiers } from "./actionResolution.ts";
import type { DamageEffect, Outcomes } from "../../types/action.ts";
import type { Defences } from "../../types/combatant.ts";
import type { Chances, DiceMode, RollEntry } from "../../types/resolution.ts";

/*
    The arithmetic every "what would this roll have done instead" reading shares: statsCollector's
    condition attribution and counterfactuals.ts both re-run one roll against a different DC or
    modifier and read the damage difference. Kept apart from either so the two cannot drift.
*/

//Minimum base rate before dividing (avoids divide-by-zero or noisy ratios near zero)
export const MIN_RATE_DIVISOR = 0.01;

//Float epsilon for detecting a meaningful probability shift between two outcome distributions
export const PROB_SHIFT_EPSILON = 0.001;

//Probability-weighted damage multiplier (roller's POV probs * roller's POV multiplier table)
export function expectedMultiplier(probs: Chances, multTable: OutcomeTable = MULTIPLIER_TABLE): number {
    return OUTCOME_KEYS.reduce((sum, key) => sum + (probs[key] ?? 0) * (multTable[key] ?? 0), 0);
}

//True when two outcome distributions differ by more than rounding noise
export function probsShifted(a: Chances = {}, b: Chances = {}): boolean {
    return OUTCOME_KEYS.some(key => Math.abs((a[key] ?? 0) - (b[key] ?? 0)) > PROB_SHIFT_EPSILON);
}

//Probability-weighted expected damage gain for avg/choose mode
export function computeDamageGain(damageEffects: DamageEffect[], multiplierGain: number): number {
    return Math.round(
        damageEffects.reduce((sum, e) => sum + avgOfDice(e.number, multiplierGain), 0)
    );
}

/*
    Expected damage difference between two probability-weighted multipliers. Each damage type is run
    through the target's resistances separately rather than differencing one total: a resistance
    clamps per instance, so subtracting afterwards credits a hypothetical with damage the target
    would have absorbed. Falls back to the flat difference when there is no target to read.
*/
export function damageGainBetweenMultipliers(
    damageEffects: DamageEffect[], withMult: number, withoutMult: number, targetChar: Defences | null | undefined,
): number {
    if (!targetChar) return computeDamageGain(damageEffects, withMult - withoutMult);
    return Math.round(damageEffects.reduce((sum, e) => {
        const raw = applyDamageModifiers(avgOfDice(e.number, withMult), e.damageType, targetChar, e.category);
        const base = applyDamageModifiers(avgOfDice(e.number, withoutMult), e.damageType, targetChar, e.category);
        return sum + raw - base;
    }, 0));
}

//Raw avg damage for a specific outcome using each effect's own multiplier
export function rawDamageForOutcome(outcomeEffects: Outcomes | undefined, key: Outcome): number {
    const effects = (outcomeEffects?.[key]?.effects ?? []).filter(e => e.type === "damage");
    return Math.round(effects.reduce((sum, e) => sum + avgOfDice(e.number, e.multiplier ?? 1), 0));
}

/*
    The dice a counterfactual scales. Luck resolved one outcome, so its effects are the dice that were
    rolled. Avg and choose both read the 1x baseline degree off the outcome table instead: avg's own
    effects are every degree's dice at once, each already weighted by its chance, and scaling that by
    a change in the expected multiplier would count the shift against itself.
*/
export function getDamageEffects(
    entry: Pick<RollEntry, "effects" | "outcomeEffects" | "reverseOutcome">, diceMode: DiceMode,
): DamageEffect[] {
    if (diceMode === "luck") return (entry.effects ?? []).filter(e => e.type === "damage");
    const baseKey = entry.reverseOutcome ? "failure" : "success";
    return (entry.outcomeEffects?.[baseKey]?.effects ?? []).filter(e => e.type === "damage");
}

//Rate at which the actor's action "hits" (attacks: success+criticalSuccess; saves: target's failure+criticalFailure)
export function successRateMultiplier(actualNorm: Chances, baselineNorm: Chances, isSave = false): number | null {
    const hitKeys: Outcome[] = isSave ? ["failure", "criticalFailure"] : ["success", "criticalSuccess"];
    const actualRate = hitKeys.reduce((s, k) => s + (actualNorm[k] ?? 0), 0);
    const baseRate = hitKeys.reduce((s, k) => s + (baselineNorm[k] ?? 0), 0);
    return baseRate > MIN_RATE_DIVISOR ? Math.round((actualRate / baseRate) * 100) / 100 : null;
}
