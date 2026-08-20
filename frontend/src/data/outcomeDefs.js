//Keep in sync with backend/data/outcomeDefs.js, cannot share directly since frontend can't import backend files
export const OUTCOME_LABELS = { criticalSuccess: "Critical Success", success: "Success", failure: "Failure", criticalFailure: "Critical Failure" };
//Worst to best, so an index into this is a degree of success that a step can be added to
export const OUTCOME_KEYS_INDEXED = ["criticalFailure", "failure", "success", "criticalSuccess"];
export const FLIP_OUTCOME = { criticalSuccess: "criticalFailure", success: "failure", failure: "success", criticalFailure: "criticalSuccess" };
