import type { DurationType } from "../../../backend/data/durationDefs.ts";

export { DURATION_DEFS } from "../../../backend/data/durationDefs.ts";
export type { DurationType };

export const ACTOR_DURATIONS: ReadonlySet<DurationType> = new Set<DurationType>(["endOfNextTurn", "startOfNextTurn", "currentTurn", "sustained"]);
