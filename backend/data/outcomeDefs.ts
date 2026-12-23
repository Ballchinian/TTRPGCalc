export type Outcome = "criticalSuccess" | "success" | "failure" | "criticalFailure";
export type OutcomeTable = Readonly<Record<Outcome, number>>;

export const OUTCOME_KEYS = Object.freeze(["criticalSuccess", "success", "failure", "criticalFailure"] as const);
export const OUTCOME_KEYS_INDEXED = Object.freeze(["criticalFailure", "failure", "success", "criticalSuccess"] as const);

//The degree at an index of OUTCOME_KEYS_INDEXED, held to the ends: nothing is worse than a critical failure
export const outcomeAt = (index: number) =>
    OUTCOME_KEYS_INDEXED[Math.max(0, Math.min(OUTCOME_KEYS_INDEXED.length - 1, index))] as Outcome;

export const OUTCOME_LABELS: Readonly<Record<Outcome, string>> = Object.freeze({ criticalSuccess: "Critical Success", success: "Success", failure: "Failure", criticalFailure: "Critical Failure" });
export const FLIP_OUTCOME: Readonly<Record<Outcome, Outcome>> = Object.freeze({ criticalSuccess: "criticalFailure", success: "failure", failure: "success", criticalFailure: "criticalSuccess" });
export const MULTIPLIER_TABLE: OutcomeTable = Object.freeze({ criticalSuccess: 2, success: 1, failure: 0, criticalFailure: 0 });
//PF2e saves read from the target's side, so a critical failure is the target's and doubles the damage
export const BASIC_SAVE_MULTIPLIER_TABLE: OutcomeTable = Object.freeze({ criticalSuccess: 0, success: 0.5, failure: 1, criticalFailure: 2 });
