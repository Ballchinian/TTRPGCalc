import { OUTCOME_KEYS, type Outcome } from "../../data/outcomeDefs.ts";
import type { ActionEntry, Chances } from "../../types/resolution.ts";

export const mostLikelyOutcome = (chances: Chances = {}): Outcome =>
    OUTCOME_KEYS.reduce((best, key) => ((chances[key] ?? 0) > (chances[best] ?? 0) ? key : best));

//The outcome each target's roll landed on, or the likeliest one where no die was rolled
export const rollOutcomes = (entries: ActionEntry[]) => Object.fromEntries(
    entries.filter(entry => entry.actionType === "roll").map(({ id, outcomeKey, chanceOfOutcome }) => [id, {
        rollOutcome: { outcomeKey, avgOutcomeKey: outcomeKey ? undefined : mostLikelyOutcome(chanceOfOutcome) },
    }]),
);
