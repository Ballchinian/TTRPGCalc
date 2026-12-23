import type { Outcome } from "../data/outcomeDefs.ts";

//The same outcomes with every value replaced, typed where Object.fromEntries would lose the keys
export const mapOutcomes = <From, To>(
    outcomes: Partial<Record<Outcome, From>> | undefined,
    change: (value: From, key: Outcome) => To,
) => Object.fromEntries(
    Object.entries(outcomes ?? {}).map(([key, value]) => [key, change(value, key as Outcome)]),
) as Partial<Record<Outcome, To>>;
