import degreeOfSuccess from "../../../backend/utility/successTable.ts";
import type { Outcome } from "../../../backend/data/outcomeDefs.ts";
import type { Combatant } from "../../../backend/types/combatant.ts";
import type { AppliedCondition } from "../../../backend/types/condition.ts";

export { degreeOfSuccess };

//PF2e's standard DC, for an effect that never recorded one
export const DEFAULT_COUNTERACT_DC = 15;

//PF2e: how many ranks above the counteracting one each degree reaches. A critical failure reaches nothing
const REACH: Partial<Record<Outcome, number>> = { criticalSuccess: 3, success: 1, failure: -1 };
const SPELL_DC_BASE = 10;
const D20 = Array.from({ length: 20 }, (_, i) => i + 1);

export function reachOfOutcome(outcome: Outcome, counteractRank: number) {
    const reach = REACH[outcome];
    return reach === undefined ? null : counteractRank + reach;
}

export function counteracts(outcome: Outcome, counteractRank: number, targetRank: number) {
    const reach = reachOfOutcome(outcome, counteractRank);
    return reach !== null && targetRank <= reach;
}

export const effectDefence = (effect: Pick<AppliedCondition, "counteract"> | null | undefined) => ({
    rank: effect?.counteract?.rank ?? 1,
    dc: effect?.counteract?.dc ?? DEFAULT_COUNTERACT_DC,
    recorded: !!effect?.counteract,
});

export const counteractModifier = (char: Pick<Combatant, "stats"> | null | undefined) => (Number(char?.stats?.attributes?.dc) || 0) - SPELL_DC_BASE;

export function outcomeChances(targetDC: number, rollModifier: number) {
    const chances: Record<Outcome, number> = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
    D20.forEach(roll => { chances[degreeOfSuccess(targetDC, rollModifier, roll)]++; });
    return Object.fromEntries(Object.entries(chances).map(([outcome, faces]) => [outcome, faces / D20.length])) as Record<Outcome, number>;
}

export function mostLikelyOutcome(targetDC: number, rollModifier: number) {
    const chances = outcomeChances(targetDC, rollModifier);
    return (Object.keys(chances) as Outcome[]).reduce<Outcome>((best, key) => (chances[key] > chances[best] ? key : best), "criticalFailure");
}
