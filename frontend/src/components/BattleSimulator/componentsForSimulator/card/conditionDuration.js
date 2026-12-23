import { ACTOR_DURATIONS } from "../../../../data/durationDefs";

const ON_APPLIERS_TURN = new Set(["endOfNextTurn", "startOfNextTurn", "sustained"]);

export const NEEDS_ACTOR = "Select an active actor before using this duration type.";
export const lacksActor = (type, actor) => ACTOR_DURATIONS.has(type) && !actor;

export function buildDuration({ durationType: type, remaining }, actor, round) {
    if (type === "rounds") return { type, remaining };
    if (type === "currentTurn") return { type, actorId: actor.id };
    if (type === "startOfTargetTurn") return { type, appliedRound: round };
    if (ON_APPLIERS_TURN.has(type)) return { type, actorId: actor.id, actorName: actor.name, appliedRound: round };
    return { type };
}
