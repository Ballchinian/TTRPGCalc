import { ACTOR_DURATIONS, type DurationType } from "../../../../data/durationDefs";
import type { Duration } from "../../../../../../backend/types/condition.ts";
import type { PickedCharacter } from "../../../../store/battle/battleState";

export interface DurationChoice {
    durationType: DurationType;
    remaining: number;
}

type Actor = PickedCharacter | null;

const ON_APPLIERS_TURN = new Set<DurationType>(["endOfNextTurn", "startOfNextTurn", "sustained"]);

export const NEEDS_ACTOR = "Select an active actor before using this duration type.";
export const lacksActor = (type: DurationType, actor: Actor) => ACTOR_DURATIONS.has(type) && !actor;

export function buildDuration({ durationType: type, remaining }: DurationChoice, actor: Actor, round: number): Duration {
    if (type === "rounds") return { type, remaining, actorId: actor?.id };
    if (type === "currentTurn") return { type, actorId: actor?.id };
    if (type === "startOfTargetTurn") return { type, appliedRound: round };
    if (ON_APPLIERS_TURN.has(type)) return { type, actorId: actor?.id, actorName: actor?.name, appliedRound: round };
    return { type };
}
