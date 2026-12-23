import type { Outcome } from "../data/outcomeDefs.ts";

export const outcomeEntries = <Value>(outcomes: Partial<Record<Outcome, Value>> | undefined) =>
    Object.entries(outcomes ?? {}) as [Outcome, Value][];

//The same outcomes with every value replaced, typed where Object.fromEntries would lose the keys
export const mapOutcomes = <From, To>(
    outcomes: Partial<Record<Outcome, From>> | undefined,
    change: (value: From, key: Outcome) => To,
) => Object.fromEntries(
    outcomeEntries(outcomes).map(([key, value]) => [key, change(value, key)]),
) as Partial<Record<Outcome, To>>;
