import type { Outcome } from "../data/outcomeDefs.ts";

export const outcomeEntries = <Value>(outcomes: Partial<Record<Outcome, Value>> | undefined) =>
    Object.entries(outcomes ?? {}) as [Outcome, Value][];

export const mapOutcomes = <From, To>(
    outcomes: Partial<Record<Outcome, From>> | undefined,
    change: (value: From, key: Outcome) => To,
) => Object.fromEntries(
    outcomeEntries(outcomes).map(([key, value]) => [key, change(value, key)]),
) as Partial<Record<Outcome, To>>;
