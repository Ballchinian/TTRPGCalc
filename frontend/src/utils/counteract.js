import degreeOfSuccess from "../../../backend/utility/successTable.ts";

export { degreeOfSuccess };

//PF2e's standard DC, for an effect that never recorded one
export const DEFAULT_COUNTERACT_DC = 15;

//PF2e: how many ranks above the counteracting one each degree reaches. A critical failure reaches nothing
const REACH = { criticalSuccess: 3, success: 1, failure: -1 };
const SPELL_DC_BASE = 10;
const D20 = Array.from({ length: 20 }, (_, i) => i + 1);

export const reachOfOutcome = (outcome, counteractRank) =>
    (outcome in REACH ? counteractRank + REACH[outcome] : null);

export function counteracts(outcome, counteractRank, targetRank) {
    const reach = reachOfOutcome(outcome, counteractRank);
    return reach !== null && targetRank <= reach;
}

export const effectDefence = (effect) => ({
    rank: effect?.counteract?.rank ?? 1,
    dc: effect?.counteract?.dc ?? DEFAULT_COUNTERACT_DC,
    recorded: !!effect?.counteract,
});

export const counteractModifier = (char) => (Number(char?.stats?.attributes?.dc) || 0) - SPELL_DC_BASE;

export function outcomeChances(targetDC, rollModifier) {
    const chances = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
    D20.forEach(roll => { chances[degreeOfSuccess(targetDC, rollModifier, roll)]++; });
    return Object.fromEntries(Object.entries(chances).map(([outcome, faces]) => [outcome, faces / D20.length]));
}

export function mostLikelyOutcome(targetDC, rollModifier) {
    const chances = outcomeChances(targetDC, rollModifier);
    return Object.keys(chances).reduce((best, key) => (chances[key] > chances[best] ? key : best), "criticalFailure");
}
