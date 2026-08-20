/*
    Counteracting an effect: roll a counteract check against the effect's DC, then weigh the ranks. A
    better roll reaches higher, so a 1st-rank dispel strips a 4th-rank effect only on a critical
    success. This is the other half of the caster question the app exists to answer, because a debuff
    that gets dispelled on the next turn was worth a fraction of what the recap credits it with.

    Resolved on this side rather than through the resolver: the DC belongs to the effect, not to any
    stat on the creature carrying it, and the resolver only ever reads a DC off a character sheet.
*/
import { OUTCOME_KEYS_INDEXED } from "../data/outcomeDefs";

//PF2e: beating or missing the DC by this margin moves the degree one step
const CRIT_MARGIN = 10;

//Standard DC when an effect never recorded one, e.g. a condition put on by hand
export const DEFAULT_COUNTERACT_DC = 15;

/*
    Mirror of backend/utility/successTable.js at the default critical threshold. The parity block in
    counteract.test.js compares the two across every roll, DC and modifier, so a change to one that
    is not made to the other fails rather than quietly splitting the maths.
*/
export function degreeOfSuccess(targetDC, rollModifier, diceResult) {
    const total = diceResult + rollModifier;
    let degree = 0;
    if (diceResult === 20) degree++;
    else if (diceResult === 1) degree--;

    let index;
    if (total <= targetDC - CRIT_MARGIN) {
        if (degree === -1) degree = 0;
        index = 0;
    } else if (total < targetDC) {
        index = 1;
    } else if (total >= targetDC + CRIT_MARGIN) {
        if (degree === 1) degree = 0;
        index = 3;
    } else {
        index = 2;
    }
    return OUTCOME_KEYS_INDEXED[Math.max(0, Math.min(3, index + degree))];
}

//How far above your own rank each degree reaches. A critical failure does nothing at all.
const REACH = { criticalSuccess: 3, success: 1, failure: -1 };

//True when the outcome strips the effect
export function counteracts(outcome, counteractRank, targetRank) {
    const reach = REACH[outcome];
    if (reach === undefined) return false;
    return targetRank <= counteractRank + reach;
}

//What each degree is allowed to reach, for showing the player why it did or did not work
export const reachOfOutcome = (outcome, counteractRank) => {
    const reach = REACH[outcome];
    return reach === undefined ? null : counteractRank + reach;
};

//The rank and DC an effect defends itself with. A hand-applied condition recorded neither, so both
//fall back to something the player can correct before rolling.
export const effectDefence = (effect) => ({
    rank: effect?.counteract?.rank ?? 1,
    dc: effect?.counteract?.dc ?? DEFAULT_COUNTERACT_DC,
    recorded: !!effect?.counteract,
});

//A caster counteracts with their spell attack roll, which the sheet stores as the spell DC minus 10
export const counteractModifier = (char) => (Number(char?.stats?.attributes?.dc) || 0) - CRIT_MARGIN;

//Chance of each degree, for the averaged modes where nothing is rolled
export function outcomeChances(targetDC, rollModifier) {
    const chances = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
    for (let roll = 1; roll <= 20; roll++) chances[degreeOfSuccess(targetDC, rollModifier, roll)]++;
    return Object.fromEntries(Object.entries(chances).map(([k, v]) => [k, v / 20]));
}

//The degree the averaged modes report: the one the die lands on most often
export function mostLikelyOutcome(targetDC, rollModifier) {
    const chances = outcomeChances(targetDC, rollModifier);
    return Object.keys(chances).reduce((best, key) => (chances[key] > chances[best] ? key : best), "criticalFailure");
}
